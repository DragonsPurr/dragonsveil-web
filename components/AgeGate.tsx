import { confirmAge } from '@/app/lib/age-gate-actions';
import Link from 'next/link';

type AgeGateProps = {
  /** Where "Take me back" goes, e.g. the SFW shop or portfolio. */
  leaveHref: string;
};

/** Shown instead of NSFW content until the visitor confirms they are an adult. */
export function AgeGate({ leaveHref }: AgeGateProps) {
  return (
    <section
      aria-labelledby="age-gate-title"
      className="container mx-auto max-w-2xl rounded-lg border border-red-800 bg-black/85 px-6 py-8 md:px-10 md:py-10 text-center"
    >
      <h1 id="age-gate-title" className="dp-page-header">
        Adults only
      </h1>
      <p className="dp-body-text mb-4">
        This section contains mature artwork, including nudity and adult themes.
      </p>
      <p className="dp-body-text mb-8">
        You must be 18 or older, and of legal age where you live, to enter.
      </p>
      <form action={confirmAge} className="flex flex-col sm:flex-row items-center justify-center gap-4">
        <button type="submit" className="dp-form-button">
          I am 18 or older — enter
        </button>
        <Link href={leaveHref} className="dp-link font-cinzel text-lg">
          Take me back
        </Link>
      </form>
    </section>
  );
}
