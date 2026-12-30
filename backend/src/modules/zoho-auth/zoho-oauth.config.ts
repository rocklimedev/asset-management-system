import { ServiceUnavailableException } from '@nestjs/common';

export const REQUIRED_SCOPES = [
  'ZohoMail.organization.accounts.READ',
  'ZohoMail.organization.accounts.CREATE',
  'ZohoMail.accounts.READ',
  'ZohoMail.messages.CREATE',
  'ZohoCliq.Users.READ',
  'ZohoCliq.Users.CREATE',
  'ZohoCliq.Channels.READ',
  'ZohoCliq.Channels.UPDATE',
  'ZohoCliq.Bots.READ',
  'ZohoCliq.Webhooks.CREATE',
];
export const REQUIRED_CLIQ_MINI_SCOPES = [
  'ZohoCliq.Chats.READ',
  'ZohoCliq.Channels.READ',
  'ZohoCliq.Messages.READ',
  'ZohoCliq.Webhooks.CREATE',
  'ZohoCliq.Attachments.CREATE',
  'ZohoCliq.Attachments.READ',
  'AaaServer.profile.READ',
];

function configuredScopes(required: string[], additional = '') {
  return [...new Set([...required, ...additional.split(/[,\s]+/).filter(Boolean)])];
}

const CENTERS: Record<string, string> = {
  us: 'zoho.com',
  in: 'zoho.in',
  eu: 'zoho.eu',
  au: 'zoho.com.au',
  jp: 'zoho.jp',
  ca: 'zohocloud.ca',
  sa: 'zoho.sa',
  cn: 'zoho.com.cn',
};
export function zohoConfig() {
  const dc = (process.env.ZOHO_DATA_CENTER || 'in').trim().toLowerCase();
  const suffix = CENTERS[dc];
  if (!suffix) throw new ServiceUnavailableException('Unsupported ZOHO_DATA_CENTER');
  const endpoint = (env: string, host: string) => {
    const expected = `https://${host}.${suffix}`;
    const value = process.env[env]?.trim() || expected;
    if (value.replace(/\/$/, '') !== expected)
      throw new ServiceUnavailableException(`${env} must match configured data center`);
    return expected;
  };
  return {
    dc,
    accounts: endpoint('ZOHO_ACCOUNTS_BASE_URL', 'accounts'),
    mail: endpoint('ZOHO_API_BASE_URL', 'mail'),
    cliq: endpoint('ZOHO_CLIQ_BASE_URL', 'cliq'),
    scopes: configuredScopes(REQUIRED_SCOPES, process.env.ZOHO_ADDITIONAL_SCOPES),
    miniScopes: configuredScopes(REQUIRED_CLIQ_MINI_SCOPES, process.env.ZOHO_CLIQ_MINI_SCOPES),
    clientId: process.env.ZOHO_CLIENT_ID?.trim() || '',
    clientSecret: process.env.ZOHO_CLIENT_SECRET?.trim() || '',
    redirect: process.env.ZOHO_REDIRECT_URI?.trim() || '',
    organizationId: process.env.ZOHO_ORGANIZATION_ID?.trim() || '',
  };
}

export function oauthConfigurationIssues(config: ReturnType<typeof zohoConfig>, organization = false) {
  const issues: string[] = [];
  if (!config.clientId) issues.push('ZOHO_CLIENT_ID is missing.');
  if (!config.clientSecret) issues.push('ZOHO_CLIENT_SECRET is missing.');
  if (!config.redirect) issues.push('ZOHO_REDIRECT_URI is missing.');
  else {
    try {
      const uri = new URL(config.redirect);
      if (uri.protocol !== 'https:' && !(uri.protocol === 'http:' && uri.hostname === 'localhost'))
        issues.push('ZOHO_REDIRECT_URI must use HTTPS (localhost HTTP permitted).');
    } catch {
      issues.push('ZOHO_REDIRECT_URI must be a valid URL.');
    }
  }
  if (organization) {
    if (!config.organizationId)
      issues.push('ZOHO_ORGANIZATION_ID is missing. Set the numeric Zoho Mail organization ID.');
    else if (!/^\d+$/.test(config.organizationId))
      issues.push('ZOHO_ORGANIZATION_ID must contain the numeric Zoho Mail organization ID.');
  }
  return issues;
}

// Personal OAuth grants do not need an organization ID. Organization grants still do.
export function requireOAuthClientConfig() {
  const config = zohoConfig();
  const issues = oauthConfigurationIssues(config);
  if (issues.length) throw new ServiceUnavailableException(issues.join(' '));
  return config;
}

export function requireOAuthConfig() {
  const config = zohoConfig();
  const issues = oauthConfigurationIssues(config, true);
  if (issues.length) throw new ServiceUnavailableException(issues.join(' '));
  return config;
}
