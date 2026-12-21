import { BadRequestException, Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { IntegrationStore } from '../connectors/integration.store';
import { ZohoTokenService } from './zoho-token.service';
import { requireOAuthConfig, zohoConfig } from './zoho-oauth.config';

export function jsonValue<T>(value: T | string): T {
  return typeof value === 'string' ? JSON.parse(value) : value;
}

@Injectable()
export class ZohoAuthService {
  constructor(
    private readonly store: IntegrationStore,
    private readonly tokens: ZohoTokenService,
  ) {}
  async authorize(actorId: string) {
    const config = requireOAuthConfig();
    this.tokens.crypto();
    const expected = await this.expectedOrganization();
    const state = randomBytes(32).toString('base64url');
    await this.store.run(
      `INSERT INTO zoho_oauth_states (stateHash,actorId,expiresAt,dataCenter,organizationId,scopes)
      VALUES (:hash,:actor,DATE_ADD(NOW(), INTERVAL 10 MINUTE),:dc,:org,:scopes)`,
      {
        hash: createHash('sha256').update(state).digest('hex'),
        actor: actorId,
        dc: config.dc,
        org: expected,
        scopes: JSON.stringify(config.scopes),
      },
    );
    await this.store.log('OAUTH_START', 'zoho', 'PENDING', actorId);
    const url = new URL(`${config.accounts}/oauth/v2/auth`);
    url.search = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: config.redirect,
      response_type: 'code',
      access_type: 'offline',
      prompt: 'consent',
      scope: config.scopes.join(','),
      state,
    }).toString();
    return { authorizationUrl: url.toString(), expiresIn: 600 };
  }
  private async expectedOrganization() {
    const config = zohoConfig();
    const previous = await this.store.one(
      "SELECT organizationId,dataCenter,scopes FROM zoho_connections WHERE id='zoho'",
    );
    if (previous?.organizationId && previous.dataCenter !== config.dc)
      throw new BadRequestException('Zoho data center differs from the existing connection');
    // Resolve the Cliq identifier before replacing a legacy connection.
    let expected = previous?.organizationId || '';
    if (expected && jsonValue<string[]>(previous?.scopes || []).some(s => s.startsWith('ZohoMail.'))) {
      expected = await this.discoverOrganization(await this.tokens.getAccessToken());
      await this.store.run(
        "UPDATE zoho_connections SET organizationId=:expected,accountEmail=NULL WHERE id='zoho' AND organizationId=:old",
        { expected, old: previous?.organizationId },
      );
    }
    return expected;
  }

  async callback(state?: string, code?: string, denied?: string) {
    if (!state || state.length > 256) throw new BadRequestException('Invalid OAuth state');
    return this.store.locked('zoho:auth', async () => {
      const hash = createHash('sha256').update(state).digest('hex');
      const row = await this.store.one(
        `SELECT s.* FROM zoho_oauth_states s
        JOIN users u ON u.id=s.actorId JOIN role_permissions rp ON rp.role_id=u.role_id
        JOIN permissions p ON p.id=rp.permission_id AND p.\`key\`='integrations:manage'
        WHERE s.stateHash=:hash AND s.usedAt IS NULL AND s.expiresAt>NOW() AND u.status='ACTIVE' LIMIT 1`,
        { hash },
      );
      if (!row)
        throw new BadRequestException(
          'OAuth state expired, already used, or administrator permission revoked',
        );
      await this.store.run('UPDATE zoho_oauth_states SET usedAt=NOW() WHERE stateHash=:hash', {
        hash,
      });
      const config = requireOAuthConfig();
      if (row.dataCenter !== config.dc)
        throw new BadRequestException('Zoho configuration changed; restart authorization');
      if (denied || !code || code.length > 4096) {
        await this.store.log('OAUTH_CALLBACK', 'zoho', 'FAILED', row.actorId, 'CONSENT_DENIED');
        throw new BadRequestException('Zoho authorization denied or code missing');
      }
      try {
        const data = await this.tokens.tokenRequest('/oauth/v2/token', {
          grant_type: 'authorization_code',
          code,
          client_id: config.clientId,
          client_secret: config.clientSecret,
          redirect_uri: config.redirect,
        });
        // Zoho may omit scope in the exchange response; retain the exact consent request.
        if (!data.scope) data.scope = jsonValue<string[]>(row.scopes).join(',');
        const org = await this.discoverOrganization(data.access_token);
        const current = await this.store.one("SELECT organizationId FROM zoho_connections WHERE id='zoho'");
        if ((row.organizationId && row.organizationId !== org) ||
            (current?.organizationId && current.organizationId !== org))
          throw new BadRequestException('Reconnect with the original Zoho organization.');
        await this.tokens.save(data, org);
        await this.store.log('OAUTH_CONNECTED', 'zoho', 'COMPLETED', row.actorId);
        return this.status();
      } catch (error) {
        await this.store.log(
          'OAUTH_CALLBACK',
          'zoho',
          'FAILED',
          row.actorId,
          'OAUTH_EXCHANGE_FAILED',
        );
        if (error instanceof BadRequestException) throw error;
        throw new BadRequestException(
          'Zoho exchange failed; restart authorization and check client configuration.',
        );
      }
    });
  }
  private async discoverOrganization(token: string): Promise<string> {
    if (!token) throw new BadRequestException('Missing Zoho access token');
    const response = await fetch(zohoConfig().cliq + '/api/v2/users?limit=5', {
      headers: { Authorization: 'Zoho-oauthtoken ' + token },
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    });
    const body = response.ok ? await response.json() : null;
    const ids = new Set<string>();
    for (const account of Array.isArray(body?.data) ? body.data : []) {
      const id = account?.zoid;
      if (typeof id === 'number' && !Number.isSafeInteger(id)) continue;
      if (/^[1-9][0-9]*$/.test(String(id))) ids.add(String(id));
    }
    if (ids.size !== 1)
      throw new BadRequestException('Could not identify one organization. Connect a Zoho Cliq administrator account.');
    return [...ids][0];
  }

  async organizationId(): Promise<string> {
    const row = await this.store.one("SELECT organizationId FROM zoho_connections WHERE id='zoho' AND status='CONNECTED'");
    if (!row?.organizationId || !/^\d+$/.test(row.organizationId))
      throw new BadRequestException('Reconnect Zoho Cliq first.');
    return row.organizationId;
  }

  async status() {
    const row = await this.store
      .one(`SELECT organizationId,organizationName,accountEmail,dataCenter,status,tokenHealth,
      tokenExpiresAt,lastAuthenticatedAt,lastHealthCheckAt,lastSyncAt,scopes FROM zoho_connections WHERE id='zoho'`);
    const scopes = row ? jsonValue<string[]>(row.scopes || []) : [];
    return {
      ...row,
      status: row?.status || 'DISCONNECTED',
      scopes,
      requiredScopes: zohoConfig().scopes,
      missingScopes: zohoConfig().scopes.filter((s) => !scopes.includes(s)),
    };
  }
  async disconnect(actorId: string) {
    // Preserve the Cliq organization binding before revoking a legacy grant.
    await this.expectedOrganization();
    return this.store.locked('zoho:auth', async () => {
      const row = await this.store.one(
        "SELECT encryptedRefreshToken FROM zoho_connections WHERE id='zoho'",
      );
      // Keep credentials if remote revocation fails, so an administrator can retry.
      if (row?.encryptedRefreshToken) {
        await this.tokens.tokenRequest('/oauth/v2/revoke/token', {
          token: this.tokens.crypto().decrypt(row.encryptedRefreshToken, 'zoho:refresh'),
        });
      }
      await this.store
        .run(`UPDATE zoho_connections SET encryptedAccessToken=NULL,encryptedRefreshToken=NULL,
        tokenExpiresAt=NULL,status='DISCONNECTED',tokenHealth='DISCONNECTED',scopes=JSON_ARRAY() WHERE id='zoho'`);
      await this.store.run('UPDATE zoho_oauth_states SET usedAt=NOW() WHERE usedAt IS NULL');
      await this.store.log('OAUTH_DISCONNECTED', 'zoho', 'COMPLETED', actorId);
      return this.status();
    });
  }
}
