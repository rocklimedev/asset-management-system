import { Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { Bell, RefreshCw, Send } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { request } from '@/simple/api';

type Config = { enabled: boolean; destinationType: 'channel' | 'chat'; destination: string };
type Delivery = {
  id: string;
  kind: string;
  entityId: string;
  subject: string;
  destination: string;
  status: string;
  errorCode?: string;
  createdAt: string;
  updatedAt: string;
};
type Settings = Config & { counts: { status: string; count: number }[]; recent: Delivery[] };
const initial: Config = { enabled: false, destinationType: 'channel', destination: '' };

export function CliqNotificationSettings() {
  const [form, setForm] = useState<Config>(initial);
  const [settings, setSettings] = useState<Settings>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const confirm = useConfirm();
  const load = async (reset = false) => {
    const data = await request<Settings>('GET', '/cliq-notifications');
    setSettings(data);
    if (reset)
      setForm({
        enabled: data.enabled,
        destinationType: data.destinationType,
        destination: data.destination,
      });
  };
  useEffect(() => {
    void load(true).catch((e) =>
      setError(e.message || 'Could not load Cliq notification settings.'),
    );
  }, []);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to complete the request.');
    } finally {
      setBusy(false);
    }
  }
  const dirty =
    !settings ||
    form.enabled !== settings.enabled ||
    form.destinationType !== settings.destinationType ||
    form.destination.trim() !== settings.destination;
  const count = (status: string) => settings?.counts.find((c) => c.status === status)?.count ?? 0;
  return (
    <Card>
      <CardHeader className="flex-col gap-2">
        <CardTitle className="flex items-center gap-2">
          <Bell aria-hidden="true" />
          Cliq notifications
        </CardTitle>
        <CardDescription>
          Send asset alerts and IT request updates to a dedicated private IT channel or group chat.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="text-sm text-muted-foreground">
            {notice}
          </p>
        )}
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await request('PATCH', '/cliq-notifications', {
                ...form,
                destination: form.destination.trim(),
              });
              await load(true);
              setNotice('Notification settings saved.');
            });
          }}
        >
          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={form.enabled}
              onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
            />{' '}
            Enable automatic notifications
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cliq-destination-type">Destination type</Label>
              <select
                id="cliq-destination-type"
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                value={form.destinationType}
                onChange={(e) =>
                  setForm({
                    ...form,
                    destinationType: e.target.value as Config['destinationType'],
                    destination: '',
                  })
                }
              >
                <option value="channel">Channel</option>
                <option value="chat">Group chat</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cliq-destination">
                {form.destinationType === 'channel' ? 'Channel unique name' : 'Group chat ID'}
              </Label>
              <Input
                id="cliq-destination"
                required={form.enabled}
                maxLength={255}
                value={form.destination}
                placeholder={form.destinationType === 'channel' ? 'it-support' : 'Cliq chat ID'}
                onChange={(e) => setForm({ ...form, destination: e.target.value })}
              />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            {form.destinationType === 'channel'
              ? 'Find the unique name in the channel’s More Info → Connectors API endpoint.'
              : 'Use the group chat ID from Cliq. The connected Zoho account must be a participant.'}{' '}
            Queued alerts retain their original destination; request updates reply to the original
            message.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              disabled={busy || !settings || !dirty || (form.enabled && !form.destination.trim())}
            >
              Save settings
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy || dirty || !settings?.destination}
              onClick={() =>
                void run(async () => {
                  await request('POST', '/cliq-notifications/test');
                  setNotice('Test message sent to Cliq.');
                })
              }
            >
              <Send />
              Send test message
            </Button>
          </div>
        </form>
        <div className="rounded-lg border bg-muted/30 p-3 text-sm">
          <p className="font-medium">Notification events</p>
          <p className="mt-1 text-muted-foreground">
            Repair, lost, damaged, retired, disposed · Requests raised, solved and dissolved
            (including the closing comment).
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Use a private IT destination. Request text and comments will be visible to its members;
            photos and credentials are not sent.
          </p>
        </div>
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">Delivery activity</h3>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void run(async () => load())}
            >
              <RefreshCw />
              Refresh
            </Button>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            {[
              ['Pending', 'PENDING'],
              ['Sent', 'SENT'],
              ['Needs attention', 'FAILED'],
            ].map(([label, status]) => (
              <div key={status} className="rounded-md border p-3">
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="text-xl font-semibold tabular-nums">
                  {Number(count(status)) + (status === 'FAILED' ? Number(count('SENDING')) : 0)}
                </p>
              </div>
            ))}
          </div>
          {settings?.recent.length ? (
            <div className="divide-y rounded-md border">
              {settings.recent.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm"
                >
                  <div className="min-w-0">
                    <Link
                      className="font-medium whitespace-pre-line break-words hover:underline"
                      to={
                        item.kind === 'ASSET_STATUS'
                          ? '/items/' + item.entityId
                          : '/requests?id=' + item.entityId
                      }
                    >
                      {item.subject || item.kind.replace(/_/g, ' ')}
                    </Link>
                    <p className="break-all text-xs text-muted-foreground">
                      {item.destination} · {new Date(item.createdAt).toLocaleString()}
                      {item.errorCode && ' · ' + item.errorCode}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-muted px-2 py-1 text-xs">{item.status}</span>
                    {(item.status === 'FAILED' ||
                      (item.status === 'SENDING' &&
                        Date.now() - Date.parse(item.updatedAt) > 300000)) && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={async () => {
                          if (
                            await confirm({
                              title: 'Retry notification?',
                              description:
                                'Check the original Cliq conversation first. If delivery was uncertain, retrying can create a duplicate message.',
                              confirmLabel: 'Retry',
                            })
                          )
                            void run(async () => {
                              await request('POST', '/cliq-notifications/' + item.id + '/retry');
                              await load();
                            });
                        }}
                      >
                        Retry
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No notifications recorded yet.</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
