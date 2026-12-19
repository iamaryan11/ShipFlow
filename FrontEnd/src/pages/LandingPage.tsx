import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { BrandMarkIcon } from '../components/AppIcons';
import { LandingClickReticle } from '../components/LandingClickReticle';
import { LandingCursor } from '../components/LandingCursor';
import { PipelineTabs } from '../components/PipelineTabs';
import { useAuth } from '../context/AuthContext';

interface SpecItem {
  label: string;
  value: string;
}

const RUNTIME_SPECS: ReadonlyArray<SpecItem> = [
  { label: 'Network', value: 'platform-net (bridge)' },
  { label: 'Memory cap', value: '512 MiB / container' },
  { label: 'Build modes', value: 'Dockerfile | Railpack' },
  { label: 'Proxy', value: 'Caddy admin :2019' },
  { label: 'Routing', value: '*.shipflow.in (TLS)' },
];

interface GuaranteeItem {
  category: string;
  title: string;
  description: string;
  detail: string;
}

const ARCHITECTURE_GUARANTEES: ReadonlyArray<GuaranteeItem> = [
  {
    category: 'Isolation',
    title: 'One container per project',
    description:
      'Each deployment runs as shipflow-<projectId> on the private platform-net Docker bridge with DNS alias addressing and no direct host port exposure.',
    detail: '512 MiB RAM cap · no-new-privileges · unless-stopped',
  },
  {
    category: 'Queueing',
    title: 'Serialized BullMQ build worker',
    description:
      'Build jobs execute in a separate worker process backed by Redis. SIGINT and SIGTERM wait for the active build before closing connections.',
    detail: 'queue: shipflow-deployments · concurrency: 1',
  },
  {
    category: 'Build Context',
    title: 'Monorepo-safe path checks',
    description:
      'rootDirectory is normalized and verified against the resolved repository root before running Docker or Railpack. Temporary clones and plan files are removed in finally.',
    detail: 'rejects traversal outside repository root',
  },
  {
    category: 'Routing & TLS',
    title: 'Dynamic Caddy reverse proxy',
    description:
      'Exact subdomain routes are inserted at index 0 ahead of the *.shipflow.in wildcard 404 fallback, with on-demand internal PKI TLS certificates.',
    detail: 'https://<subdomain>.shipflow.in -> <container>:<port>',
  },
  {
    category: 'Access Control',
    title: 'Cookie auth and rate limiting',
    description:
      'API routes validate HTTP-only JWT cookies against a Redis blocklist on logout, behind a Redis sorted-set sliding-window limiter.',
    detail: '60 requests / 3600s per IP',
  },
  {
    category: 'Secrets',
    title: 'Encrypted env vars and BuildKit secrets',
    description:
      'Environment variables are encrypted with aes-256-gcm before persistence and passed into Railpack builds as BuildKit secrets with a SHA-256 cache-invalidation hash.',
    detail: 'injects PORT and BE_PORT defaults if omitted',
  },
];

const KNOWN_LIMITATIONS: ReadonlyArray<{ area: string; note: string }> = [
  {
    area: 'Live log bridge',
    note: 'The frontend Socket.io terminal contract is built and the server initializes Socket.io, but piping worker build output through Redis Pub/Sub into rooms is still pending.',
  },
  {
    area: 'Build concurrency',
    note: 'The BullMQ worker runs at concurrency: 1, so queued deployments execute one at a time on a single host.',
  },
  {
    area: 'Key management',
    note: 'AES-256-GCM encryption is active in code, and deployment operators should configure dedicated encryption and JWT secrets via environment variables before production use.',
  },
  {
    area: 'Status naming',
    note: 'The backend schema stores Queued while older frontend notes reference Queue; both represent the pre-build queue state.',
  },
];

export function LandingPage() {
  const { isAuthenticated, user } = useAuth();
  const landingRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    document.title = 'shipFlow — Self-hosted container PaaS';
  }, []);

  useEffect(() => {
    const container = landingRef.current;
    if (!container || typeof window === 'undefined' || !window.matchMedia) return;

    const pointerQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
    const coarseQuery = window.matchMedia('(hover: none), (pointer: coarse)');
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const PROXIMITY_RADIUS = 110;

    let enabled = false;
    let rafId: number | null = null;
    let latestX = -1000;
    let latestY = -1000;
    let hasPointer = false;

    const getCards = () =>
      Array.from(container.querySelectorAll<HTMLElement>('[data-spotlight]'));

    const resetAllCards = () => {
      container.classList.remove('sf-spot-surface-active');
      container.style.removeProperty('--surface-x');
      container.style.removeProperty('--surface-y');
      for (const card of getCards()) {
        card.dataset.spotState = 'idle';
        card.style.removeProperty('--spot-x');
        card.style.removeProperty('--spot-y');
        card.style.removeProperty('--spot-edge-opacity');
      }
    };

    const stopRaf = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const applyFrame = () => {
      rafId = null;
      if (!enabled || !hasPointer) return;

      container.classList.add('sf-spot-surface-active');
      container.style.setProperty('--surface-x', `${Math.round(latestX)}px`);
      container.style.setProperty('--surface-y', `${Math.round(latestY)}px`);

      for (const card of getCards()) {
        const rect = card.getBoundingClientRect();
        const x = latestX - rect.left;
        const y = latestY - rect.top;

        const dx = Math.max(rect.left - latestX, 0, latestX - rect.right);
        const dy = Math.max(rect.top - latestY, 0, latestY - rect.bottom);
        const dist = Math.hypot(dx, dy);

        if (dist === 0) {
          card.dataset.spotState = 'active';
          card.style.setProperty('--spot-x', `${Math.round(x)}px`);
          card.style.setProperty('--spot-y', `${Math.round(y)}px`);
          card.style.setProperty('--spot-edge-opacity', '1');
        } else if (dist <= PROXIMITY_RADIUS) {
          const clampedX = Math.min(Math.max(x, 0), rect.width);
          const clampedY = Math.min(Math.max(y, 0), rect.height);
          const falloff = Number(((1 - dist / PROXIMITY_RADIUS) * 0.55).toFixed(2));
          card.dataset.spotState = 'near';
          card.style.setProperty('--spot-x', `${Math.round(clampedX)}px`);
          card.style.setProperty('--spot-y', `${Math.round(clampedY)}px`);
          card.style.setProperty('--spot-edge-opacity', String(falloff));
        } else {
          card.dataset.spotState = 'idle';
          card.style.setProperty('--spot-edge-opacity', '0');
        }
      }
    };

    const scheduleFrame = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(applyFrame);
      }
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!enabled) return;
      if (event.pointerType && event.pointerType !== 'mouse') return;
      latestX = event.clientX;
      latestY = event.clientY;
      hasPointer = true;
      scheduleFrame();
    };

    const handleViewportChange = () => {
      if (!enabled || !hasPointer) return;
      scheduleFrame();
    };

    const handlePointerLeave = () => {
      hasPointer = false;
      stopRaf();
      resetAllCards();
    };

    const syncEnabled = () => {
      const shouldEnable =
        pointerQuery.matches && !coarseQuery.matches && !motionQuery.matches;
      if (shouldEnable === enabled) return;

      enabled = shouldEnable;
      if (enabled) {
        container.addEventListener('pointermove', handlePointerMove, { passive: true });
        container.addEventListener('pointerleave', handlePointerLeave);
        window.addEventListener('blur', handlePointerLeave);
        window.addEventListener('scroll', handleViewportChange, { passive: true });
        window.addEventListener('resize', handleViewportChange, { passive: true });
      } else {
        container.removeEventListener('pointermove', handlePointerMove);
        container.removeEventListener('pointerleave', handlePointerLeave);
        window.removeEventListener('blur', handlePointerLeave);
        window.removeEventListener('scroll', handleViewportChange);
        window.removeEventListener('resize', handleViewportChange);
        hasPointer = false;
        stopRaf();
        resetAllCards();
      }
    };

    syncEnabled();
    pointerQuery.addEventListener('change', syncEnabled);
    coarseQuery.addEventListener('change', syncEnabled);
    motionQuery.addEventListener('change', syncEnabled);

    return () => {
      pointerQuery.removeEventListener('change', syncEnabled);
      coarseQuery.removeEventListener('change', syncEnabled);
      motionQuery.removeEventListener('change', syncEnabled);
      container.removeEventListener('pointermove', handlePointerMove);
      container.removeEventListener('pointerleave', handlePointerLeave);
      window.removeEventListener('blur', handlePointerLeave);
      window.removeEventListener('scroll', handleViewportChange);
      window.removeEventListener('resize', handleViewportChange);
      stopRaf();
      resetAllCards();
    };
  }, []);

  return (
    <div
      ref={landingRef}
      className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex flex-col relative"
    >
      <div aria-hidden="true" className="sf-spot-surface-x" />
      <div aria-hidden="true" className="sf-spot-surface-y" />
      <LandingClickReticle containerRef={landingRef} />
      <LandingCursor containerRef={landingRef} />
      <a href="#main-content" className="sf-skip-link">
        Skip to content
      </a>

      <header className="sticky top-0 z-20 h-12 bg-[var(--bg)] border-b border-[var(--border)]">
        <div className="max-w-[1080px] h-full mx-auto px-4 sm:px-6 flex items-center justify-between gap-4">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-[var(--text)] focus-visible:outline-1 focus-visible:outline-[var(--accent)] focus-visible:outline-offset-2 rounded-[4px]"
          >
            <BrandMarkIcon className="w-4 h-4 shrink-0" />
            <span className="font-mono-data text-[13px] font-medium tracking-tight">
              shipFlow
            </span>
            <span className="hidden sm:inline font-mono-data text-[11px] text-[var(--text-faint)]">
              / self-hosted paas
            </span>
          </Link>

          <nav aria-label="Primary" className="flex items-center gap-2 sm:gap-3">
            <a
              href="#pipeline"
              className="hidden md:inline-flex items-center h-8 px-2 font-mono-data text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)] hover:text-[var(--text)] transition-colors duration-120"
            >
              Pipeline
            </a>
            <a
              href="#architecture"
              className="hidden md:inline-flex items-center h-8 px-2 font-mono-data text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)] hover:text-[var(--text)] transition-colors duration-120"
            >
              Architecture
            </a>

            <span
              aria-hidden="true"
              className="hidden md:inline-block w-px h-4 bg-[var(--border)]"
            />

            {isAuthenticated ? (
              <>
                {user && (
                  <span className="hidden sm:inline font-mono-data text-[11px] text-[var(--text-muted)] truncate max-w-[160px]">
                    {user.userName}
                  </span>
                )}
                <Link to="/dashboard" className="sf-btn-primary">
                  Dashboard
                </Link>
              </>
            ) : (
              <>
                <Link to="/login" className="sf-btn-ghost">
                  Log in
                </Link>
                <Link to="/signup" className="sf-btn-primary">
                  Sign up
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main id="main-content" className="flex-1 relative z-[1]">
        {/* Hero */}
        <section className="border-b border-[var(--border)]">
          <div className="max-w-[1080px] mx-auto px-4 sm:px-6 py-12 sm:py-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
              <div className="lg:col-span-7">
                <p className="font-mono-data text-[11px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  Node · BullMQ · Redis · Railpack · Docker · Caddy
                </p>

                <h1 className="mt-3 text-[28px] sm:text-[36px] font-medium leading-[1.15] tracking-[-0.025em] text-[var(--text)]">
                  Deploy repositories into isolated containers on your own host.
                </h1>

                <p className="mt-4 max-w-[540px] text-[14px] leading-[1.6] text-[var(--text-muted)]">
                  shipFlow clones a Git repository, builds an OCI image via Dockerfile or
                  Railpack, attaches the container to a private Docker bridge network, and
                  registers HTTPS subdomain routes through Caddy&apos;s admin API.
                </p>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  {isAuthenticated ? (
                    <Link to="/dashboard" className="sf-btn-primary">
                      Open dashboard
                    </Link>
                  ) : (
                    <Link to="/signup" className="sf-btn-primary">
                      Deploy a repo
                    </Link>
                  )}

                  <a href="#pipeline" className="sf-btn-ghost">
                    Inspect pipeline
                  </a>

                  {!isAuthenticated && (
                    <Link
                      to="/login"
                      className="inline-flex items-center h-8 px-2 font-mono-data text-[12px] text-[var(--text-muted)] hover:text-[var(--text)] transition-colors duration-120"
                    >
                      Existing account →
                    </Link>
                  )}
                </div>
              </div>

              <div className="lg:col-span-5">
                <div
                  data-spotlight
                  className="sf-spot-card bg-[var(--panel)] border border-[var(--border)] rounded-[6px] overflow-hidden"
                >
                  <div className="h-9 px-3 border-b border-[var(--border)] bg-[#0f0f0f] flex items-center justify-between">
                    <span className="font-mono-data text-[11px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                      Runtime spec
                    </span>
                    <span className="font-mono-data text-[11px] text-[var(--text-faint)]">
                      verified in BackEnd/src
                    </span>
                  </div>

                  <dl className="divide-y divide-[var(--border)]">
                    {RUNTIME_SPECS.map((spec) => (
                      <div
                        key={spec.label}
                        className="h-10 px-3 flex items-center justify-between gap-4"
                      >
                        <dt className="font-mono-data text-[11px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
                          {spec.label}
                        </dt>
                        <dd className="font-mono-data text-[12px] text-[var(--text)] text-right">
                          {spec.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Pipeline */}
        <section id="pipeline" className="border-b border-[var(--border)] scroll-mt-12">
          <div className="max-w-[1080px] mx-auto px-4 sm:px-6 py-12 sm:py-14">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
              <div>
                <p className="font-mono-data text-[11px] uppercase tracking-[0.08em] text-[var(--text-faint)]">
                  Deployment pipeline
                </p>
                <h2 className="mt-1 text-[20px] font-medium tracking-[-0.015em] text-[var(--text)]">
                  From repository URL to routed container
                </h2>
              </div>
              <p className="font-mono-data text-[11px] text-[var(--text-muted)]">
                use arrow keys or click a stage
              </p>
            </div>

            <div data-spotlight className="sf-spot-card rounded-[6px]">
              <PipelineTabs />
            </div>
          </div>
        </section>

        {/* Architecture & Operational Guarantees */}
        <section id="architecture" className="scroll-mt-12">
          <div className="max-w-[1080px] mx-auto px-4 sm:px-6 py-12 sm:py-14">
            <div className="mb-6">
              <p className="font-mono-data text-[11px] uppercase tracking-[0.08em] text-[var(--text-faint)]">
                Architecture &amp; guarantees
              </p>
              <h2 className="mt-1 text-[20px] font-medium tracking-[-0.015em] text-[var(--text)]">
                What the server actually enforces
              </h2>
              <p className="mt-2 max-w-[620px] text-[13px] leading-relaxed text-[var(--text-muted)]">
                Every item below maps directly to the current BackEnd implementation.
                No synthetic benchmarks or external SLAs.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 border-t border-l border-[var(--border)] rounded-[6px] overflow-hidden">
              {ARCHITECTURE_GUARANTEES.map((item) => (
                <article
                  key={item.title}
                  data-spotlight
                  className="sf-spot-card bg-[var(--panel)] border-r border-b border-[var(--border)] p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <p className="font-mono-data text-[11px] uppercase tracking-[0.08em] text-[var(--text-faint)]">
                      {item.category}
                    </p>
                    <h3 className="mt-1.5 text-[14px] font-medium text-[var(--text)]">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-[13px] leading-relaxed text-[var(--text-muted)]">
                      {item.description}
                    </p>
                  </div>
                  <p className="pt-3 border-t border-[var(--border)] font-mono-data text-[11px] text-[var(--text-muted)]">
                    {item.detail}
                  </p>
                </article>
              ))}
            </div>

            {/* Honest limitations */}
            <div
              data-spotlight
              className="sf-spot-card mt-8 bg-[var(--panel)] border border-[var(--border)] rounded-[6px] overflow-hidden"
            >
              <div className="h-10 px-4 border-b border-[var(--border)] bg-[#0f0f0f] flex items-center justify-between">
                <h3 className="font-mono-data text-[11px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  Current limitations &amp; open work
                </h3>
                <span className="font-mono-data text-[11px] text-[var(--text-faint)]">
                  status disclosure
                </span>
              </div>
              <dl className="divide-y divide-[var(--border)]">
                {KNOWN_LIMITATIONS.map((entry) => (
                  <div
                    key={entry.area}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-4 px-4 py-3"
                  >
                    <dt className="sm:col-span-3 font-mono-data text-[12px] text-[var(--text)]">
                      {entry.area}
                    </dt>
                    <dd className="sm:col-span-9 text-[13px] leading-relaxed text-[var(--text-muted)]">
                      {entry.note}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-[1] border-t border-[var(--border)] bg-[var(--bg)]">
        <div className="max-w-[1080px] mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2">
              <BrandMarkIcon className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              <span className="font-mono-data text-[12px] text-[var(--text)]">
                shipFlow
              </span>
              <span className="font-mono-data text-[11px] text-[var(--text-faint)]">
                self-hosted console
              </span>
            </div>
            <p className="text-[12px] text-[var(--text-faint)]">
              No third-party analytics, ads, or tracking cookies are loaded by this frontend.
            </p>
            <p className="font-mono-data text-[11px] text-[var(--text-muted)]">
              built by luv with love ❤️‍🔥
            </p>

          </div>

          <nav
            aria-label="Footer"
            className="flex flex-wrap items-center gap-x-4 gap-y-2 font-mono-data text-[11px] text-[var(--text-muted)]"
          >
            <Link to="/login" className="hover:text-[var(--text)] transition-colors duration-120">
              Log in
            </Link>
            <Link to="/signup" className="hover:text-[var(--text)] transition-colors duration-120">
              Sign up
            </Link>
            <Link
              to="/dashboard"
              className="hover:text-[var(--text)] transition-colors duration-120"
            >
              Dashboard
            </Link>
            <Link
              to="/privacy"
              className="hover:text-[var(--text)] transition-colors duration-120"
            >
              Privacy
            </Link>
            <Link to="/terms" className="hover:text-[var(--text)] transition-colors duration-120">
              Terms
            </Link>
            <Link
              to="/security"
              className="hover:text-[var(--text)] transition-colors duration-120"
            >
              Security
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
