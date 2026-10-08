import { Copy } from 'lucide-react';
import QRCode from 'react-qr-code';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';

/** QR code + typed secret for pairing an authenticator app (Google/Microsoft Authenticator, 1Password…). */
export function TotpPairing({ uri, secret }: { uri: string; secret: string }) {
  const grouped = secret.replace(/(.{4})/g, '$1 ').trim();
  return (
    <div className="space-y-4">
      <ol className="list-decimal space-y-1.5 pl-5 text-[15px]">
        <li>
          Install an authenticator app on your phone — for example{' '}
          <strong>Google Authenticator</strong> or <strong>Microsoft Authenticator</strong>.
        </li>
        <li>
          In the app, tap “+” and scan this code. On the same phone? Type the key below instead.
        </li>
        <li>Enter the 6-digit code the app shows.</li>
      </ol>
      <div className="mx-auto w-fit rounded-lg border bg-white p-3">
        <QRCode value={uri} size={184} level="M" title="Authenticator QR code" />
      </div>
      <div className="rounded-md bg-muted p-3">
        <p className="text-xs font-bold text-muted-foreground uppercase">Setup key</p>
        <div className="mt-1 flex items-center gap-2">
          <code className="flex-1 font-mono text-[15px] break-all">{grouped}</code>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Copy setup key"
            onClick={() => {
              void navigator.clipboard?.writeText(secret).then(
                () => toast.success('Setup key copied.'),
                () => toast.error('Could not copy — please type it instead.'),
              );
            }}
          >
            <Copy aria-hidden />
          </Button>
        </div>
      </div>
    </div>
  );
}
