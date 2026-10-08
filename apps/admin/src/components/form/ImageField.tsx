import { ImagePlus, RefreshCw, Trash } from 'lucide-react';
import { useId, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { IMAGE_LIMITS, type ImageAsset, type ImagePreset } from '@vichitra/shared';
import { AssetImage, type ImageAssetLike } from '@/components/AssetImage';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Notice, Progress } from '@/components/ui/misc';
import { useServices } from '@/data/services';
import { ImageError } from '@/image/math';
import { prepareAndUpload, type UploadStage } from '@/image/pipeline';
import { cn, errorMessage } from '@/lib/utils';
import type { AssetTracker } from './useAssetTracker';

const STAGE_TEXT: Record<UploadStage, string> = {
  checking: 'Checking the photo…',
  processing: 'Resizing for the website…',
  uploading: 'Uploading…',
};

const ASPECT: Record<ImagePreset, string> = {
  design: 'aspect-[4/5]',
  post: 'aspect-[4/3]',
  cover: 'aspect-[4/3]',
  logo: 'aspect-square',
  og: 'aspect-[1200/630]',
};

/**
 * Upload / replace / remove one image. The image is resized in the browser and uploaded
 * immediately; the form still has to be saved for the website to use it.
 */
export function ImageField({
  label,
  description,
  value,
  onChange,
  preset,
  tracker,
  alt,
  placeholder,
  allowRemove = true,
  className,
}: {
  label: ReactNode;
  description?: ReactNode;
  value: ImageAssetLike | null;
  onChange: (asset: ImageAsset | null) => void;
  preset: ImagePreset;
  tracker: AssetTracker;
  alt: string;
  /** Shown when there is no image (e.g. the bundled default logo). */
  placeholder?: ReactNode;
  allowRemove?: boolean;
  className?: string;
}) {
  const id = useId();
  const { store } = useServices();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<{ stage: UploadStage; fraction: number } | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setWarnings([]);
    setProgress({ stage: 'checking', fraction: 0 });
    try {
      const { asset, warnings: w } = await prepareAndUpload(
        store,
        file,
        preset,
        (stage, fraction) => setProgress({ stage, fraction }),
      );
      tracker.track(value);
      tracker.track(asset);
      onChange(asset);
      setWarnings(w);
      toast.info('Image ready — press Save to put it on the website.');
    } catch (e) {
      setError(e instanceof ImageError ? e.message : `Upload failed: ${errorMessage(e)}`);
    } finally {
      setProgress(null);
      if (input.current) input.current.value = '';
    }
  };

  const busy = progress !== null;
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <Label htmlFor={id}>{label}</Label>
      {description ? <p className="-mt-1 text-sm text-muted-foreground">{description}</p> : null}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div
          className={cn(
            'relative w-full max-w-56 overflow-hidden rounded-md border bg-muted',
            ASPECT[preset],
            preset === 'logo' &&
              'max-w-36 bg-[repeating-conic-gradient(#eee_0_25%,#fff_0_50%)] bg-[length:16px_16px]',
          )}
        >
          {value ? (
            <AssetImage
              asset={value}
              alt={alt}
              fit={preset === 'logo' ? 'contain' : 'cover'}
              sizes="224px"
              displayWidth={480}
            />
          ) : (
            <div className="grid h-full place-items-center p-3 text-center text-sm text-muted-foreground">
              {placeholder ?? 'No image yet'}
            </div>
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <input
            ref={input}
            id={id}
            type="file"
            accept={IMAGE_LIMITS.acceptedTypes.join(',')}
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => void pick(e.target.files?.[0])}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => input.current?.click()}
              loading={busy}
              variant={value ? 'secondary' : 'primary'}
            >
              {busy ? null : value ? <RefreshCw aria-hidden /> : <ImagePlus aria-hidden />}
              {value ? 'Replace image' : 'Upload image'}
            </Button>
            {value && allowRemove ? (
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  tracker.track(value);
                  onChange(null);
                }}
              >
                <Trash aria-hidden /> Remove
              </Button>
            ) : null}
          </div>
          {progress ? (
            <div className="space-y-1" aria-live="polite">
              <p className="text-sm text-muted-foreground">{STAGE_TEXT[progress.stage]}</p>
              <Progress value={progress.fraction * 100} label="Upload progress" />
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">JPEG, PNG or WebP · up to 25 MB.</p>
          )}
          {error ? (
            <Notice tone="danger" className="py-2">
              {error}
            </Notice>
          ) : null}
          {warnings.map((w) => (
            <Notice key={w} tone="warning" className="py-2">
              {w}
            </Notice>
          ))}
        </div>
      </div>
    </div>
  );
}
