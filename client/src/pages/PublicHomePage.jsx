import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  FilePlus2,
  HardHat,
  Info,
  LockOpen,
  LogIn,
  MailCheck,
  Scale,
  Search,
  ShieldCheck,
  UserCheck
} from 'lucide-react';

export function PublicHomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-surface font-body text-on-surface">
      <header className="sticky top-0 z-40 w-full border-b border-surface-container-high bg-surface/90 shadow-xs backdrop-blur-md">
        <div className="mx-auto flex h-12 max-w-7xl items-center justify-between gap-space-sm px-space-md sm:h-14 sm:px-margin">
          <div className="flex min-w-0 items-center gap-space-sm">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-on-primary">
              <ClipboardList className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="flex min-w-0 items-center gap-space-xs">
              <span className="truncate font-headline text-headline-sm tracking-tight text-primary">
                Grievance Desk
              </span>
              <span className="hidden text-body-md text-on-surface-variant sm:inline">|</span>
              <span className="hidden truncate text-body-md font-semibold text-on-surface-variant sm:inline">
                Infrastructure Grievance Portal
              </span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-space-md">
            <Link
              to="/sign-in"
              className="inline-flex min-h-11 items-center gap-space-xs rounded-lg bg-primary px-4 py-1.5 text-label-md text-on-primary shadow-sm transition-colors hover:bg-primary-container"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>Sign in</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="w-full flex-1">
        <div className="mx-auto max-w-7xl px-space-md sm:px-margin">
          <div className="flex flex-col">
            <section className="grid grid-cols-1 items-center gap-space-md pb-space-lg pt-space-lg md:gap-gutter md:pb-space-xl md:pt-space-xl lg:grid-cols-12">
              <div className="flex flex-col space-y-space-md lg:col-span-7">
                <div className="inline-flex w-fit items-center gap-2 rounded-full bg-secondary-container px-3 py-1 text-label-sm font-semibold uppercase tracking-wider text-on-secondary-container">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
                  Grievance Resolution Register
                </div>
                <h1 className="font-headline text-display-lg tracking-tight text-primary">
                  Every grievance, tracked to closure
                </h1>
                <p className="max-w-2xl text-body-lg leading-relaxed text-on-surface-variant">
                  A single transparent register for contractors and project engineers across road and
                  infrastructure projects. Strict working-day deadlines, automatic escalation, and a
                  protected history of every change.
                </p>
                <div className="flex items-center gap-space-md pt-space-sm">
                  <Link
                    to="/sign-in"
                    className="group inline-flex min-h-12 items-center justify-center gap-space-xs rounded-lg bg-primary px-7 py-3.5 text-label-lg text-on-primary shadow-md transition-all hover:bg-primary-container"
                  >
                    <LockOpen
                      className="h-5 w-5 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                    <span>Sign in to Grievance Desk</span>
                  </Link>
                </div>
              </div>

              <div className="relative lg:col-span-5">
                <div className="relative overflow-hidden rounded-xl border border-surface-container-high bg-surface-container-lowest p-space-md shadow-md sm:p-space-lg">
                  <div className="flex flex-wrap items-start justify-between gap-space-sm border-b border-surface-container pb-3">
                    <div>
                      <span className="block text-label-sm font-semibold uppercase tracking-wider text-on-surface-variant">
                        Example
                      </span>
                      <span className="font-headline text-headline-md tracking-tight text-primary">
                        GRV-2026-0012
                      </span>
                    </div>
                    <div className="rounded-md border-2 border-dashed border-primary bg-secondary-container/40 px-3 py-1.5 text-center text-primary shadow-xs">
                      <span className="block text-label-md font-bold">Due Fri 18 Dec, 6:00 pm</span>
                    </div>
                  </div>

                  <div className="my-space-md">
                    <div className="text-label-lg font-semibold text-on-surface">
                      Running bill 14 unpaid for 60 days
                    </div>
                    <p className="mt-1 text-body-sm text-on-surface-variant">
                      Contractor claim submitted for Package 2 road works. Milestone inspection
                      certified; invoice clearance pending resolution.
                    </p>
                  </div>

                  <div className="mb-space-md space-y-2 rounded-lg border border-surface-container bg-surface-container-low p-space-md">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-label-md font-semibold text-primary">
                        <Clock className="h-4 w-4" aria-hidden="true" />
                        Deadline clock
                      </span>
                      <span className="rounded-full bg-secondary-container px-2.5 py-0.5 text-label-sm font-bold text-on-secondary-container">
                        3 working days left
                      </span>
                    </div>
                    <div className="border-t border-surface-container pt-1.5 text-body-sm leading-snug text-on-surface-variant">
                      <div className="flex items-start gap-1.5">
                        <Info className="mt-0.5 h-4 w-4 shrink-0 text-tertiary" aria-hidden="true" />
                        <span>
                          Original deadline Wed 16 Dec, paused 2 working days during contractor
                          clarification.
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-surface-container pt-2 text-label-sm text-on-surface-variant">
                    <span>Sample Case • Package 2</span>
                    <span className="font-semibold text-primary">Sharma Infra</span>
                  </div>
                </div>
              </div>
            </section>

            <section className="border-t border-surface-container py-space-lg md:py-space-xl">
              <div className="mb-space-md flex flex-col justify-between gap-space-sm md:mb-space-xl md:flex-row md:items-end">
                <div>
                  <span className="text-label-md font-semibold uppercase tracking-wider text-primary">
                    Milestone Workflow
                  </span>
                  <h2 className="mt-1 font-headline text-headline-lg tracking-tight text-primary">
                    How It Works
                  </h2>
                </div>
                <p className="max-w-lg text-body-md text-on-surface-variant">
                  Sequential checkpoints enforced from initial submission to final confirmation.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-space-sm sm:gap-space-md lg:grid-cols-4 lg:gap-gutter">
                <div className="relative flex min-w-0 flex-col justify-between rounded-xl border border-surface-container-high bg-surface-container-lowest p-space-sm shadow-sm transition-shadow hover:shadow-md sm:p-space-lg">
                  <div className="absolute right-3 top-3 select-none font-headline text-headline-md font-bold text-surface-container sm:right-4 sm:top-4 sm:text-display-lg">
                    01
                  </div>
                  <div>
                    <div className="mb-space-md flex h-10 w-10 items-center justify-center rounded-lg bg-surface-container text-primary">
                      <FilePlus2 className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <h3 className="mb-space-xs font-headline text-headline-sm text-primary">Raise</h3>
                    <div className="mb-2 text-label-sm font-semibold text-tertiary">
                      Step 1 • Submission
                    </div>
                    <p className="text-body-sm text-on-surface-variant">
                      Contractor submits a formal grievance with package, category, reference, and
                      optional claim amount.
                    </p>
                  </div>
                  <div className="mt-space-md border-t border-surface-container pt-space-md">
                    <span className="block text-label-sm text-on-surface-variant">Entry rule:</span>
                    <span className="text-label-md font-semibold text-primary">
                      Formal grievance creation
                    </span>
                  </div>
                </div>

                <div className="relative flex min-w-0 flex-col justify-between rounded-xl border border-surface-container-high bg-surface-container-lowest p-space-sm shadow-sm transition-shadow hover:shadow-md sm:p-space-lg">
                  <div className="absolute right-3 top-3 select-none font-headline text-headline-md font-bold text-surface-container sm:right-4 sm:top-4 sm:text-display-lg">
                    02
                  </div>
                  <div>
                    <div className="mb-space-md flex h-10 w-10 items-center justify-center rounded-lg bg-secondary-container text-on-secondary-container">
                      <MailCheck className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <h3 className="mb-space-xs font-headline text-headline-sm text-primary">
                      Acknowledge
                    </h3>
                    <div className="mb-2 text-label-sm font-semibold text-tertiary">
                      Step 2 • Receipt Verification
                    </div>
                    <p className="text-body-sm text-on-surface-variant">
                      Level 1 package engineer must acknowledge within 2 working days.
                    </p>
                  </div>
                  <div className="mt-space-md border-t border-surface-container pt-space-md">
                    <span className="block text-label-sm text-on-surface-variant">
                      Strict deadline:
                    </span>
                    <span className="text-label-md font-semibold text-primary">
                      Within 2 working days
                    </span>
                  </div>
                </div>

                <div className="relative flex min-w-0 flex-col justify-between rounded-xl border border-surface-container-high bg-surface-container-lowest p-space-sm shadow-sm transition-shadow hover:shadow-md sm:p-space-lg">
                  <div className="absolute right-3 top-3 select-none font-headline text-headline-md font-bold text-surface-container sm:right-4 sm:top-4 sm:text-display-lg">
                    03
                  </div>
                  <div>
                    <div className="mb-space-md flex h-10 w-10 items-center justify-center rounded-lg bg-surface-container text-primary">
                      <Search className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <h3 className="mb-space-xs font-headline text-headline-sm text-primary">
                      Review and reply
                    </h3>
                    <div className="mb-2 text-label-sm font-semibold text-tertiary">
                      Step 3 • Investigation
                    </div>
                    <p className="text-body-sm text-on-surface-variant">
                      Level 1 must resolve within 7 working days. If clarification is requested, the
                      clock pauses until the contractor replies.
                    </p>
                  </div>
                  <div className="mt-space-md border-t border-surface-container pt-space-md">
                    <span className="block text-label-sm text-on-surface-variant">
                      Strict deadline:
                    </span>
                    <span className="text-label-md font-semibold text-primary">
                      Within 7 working days (pausable)
                    </span>
                  </div>
                </div>

                <div className="relative flex min-w-0 flex-col justify-between rounded-xl border border-surface-container-high bg-surface-container-lowest p-space-sm shadow-sm transition-shadow hover:shadow-md sm:p-space-lg">
                  <div className="absolute right-3 top-3 select-none font-headline text-headline-md font-bold text-surface-container sm:right-4 sm:top-4 sm:text-display-lg">
                    04
                  </div>
                  <div>
                    <div className="mb-space-md flex h-10 w-10 items-center justify-center rounded-lg bg-surface-container text-primary">
                      <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <h3 className="mb-space-xs font-headline text-headline-sm text-primary">
                      Resolve and confirm
                    </h3>
                    <div className="mb-2 text-label-sm font-semibold text-tertiary">
                      Step 4 • Closure
                    </div>
                    <p className="text-body-sm text-on-surface-variant">
                      Contractor has 10 working days to accept or dispute. A resolved grievance with
                      no reply closes on its own.
                    </p>
                  </div>
                  <div className="mt-space-md border-t border-surface-container pt-space-md">
                    <span className="block text-label-sm text-on-surface-variant">
                      Confirmation window:
                    </span>
                    <span className="text-label-md font-semibold text-primary">
                      10 working days to accept/dispute
                    </span>
                  </div>
                </div>
              </div>
            </section>

            <section className="border-t border-surface-container py-space-lg md:py-space-xl">
              <div className="mb-space-md max-w-3xl md:mb-space-xl">
                <span className="text-label-md font-semibold uppercase tracking-wider text-primary">
                  Escalation Protocol
                </span>
                <h2 className="mt-1 font-headline text-headline-lg tracking-tight text-primary">
                  Automated Escalation Ladder
                </h2>
                <p className="mt-2 text-body-md leading-relaxed text-on-surface-variant">
                  If a working-day deadline is missed, the grievance escalates automatically without
                  manual intervention.
                </p>
              </div>

              <div className="relative grid grid-cols-2 gap-space-sm sm:gap-space-md md:grid-cols-4">
                <div className="flex min-w-0 flex-col justify-between rounded-xl border border-surface-container-high bg-surface-container-lowest p-space-sm shadow-sm sm:p-space-lg">
                  <div>
                    <div className="mb-space-sm inline-flex items-center gap-1.5 rounded bg-secondary-container px-2.5 py-1 text-label-sm font-bold text-on-secondary-container">
                      Level 1
                    </div>
                    <h3 className="mb-1 font-headline text-headline-sm text-primary">
                      Package Engineer
                    </h3>
                    <div className="mb-space-sm text-label-md font-semibold text-on-surface">
                      Package engineer
                    </div>
                    <p className="text-body-sm text-on-surface-variant">
                      2 working days to acknowledge, 7 working days to resolve.
                    </p>
                  </div>
                  <div className="mt-space-md border-t border-surface-container pt-space-sm text-label-sm text-on-surface-variant">
                    Level 1 normally
                  </div>
                </div>

                <div className="flex min-w-0 flex-col justify-between rounded-xl border border-surface-container-high bg-surface-container-lowest p-space-sm shadow-sm sm:p-space-lg">
                  <div>
                    <div className="mb-space-sm inline-flex items-center gap-1.5 rounded bg-surface-container-high px-2.5 py-1 text-label-sm font-bold text-primary">
                      Level 2
                    </div>
                    <h3 className="mb-1 font-headline text-headline-sm text-primary">
                      Project Director
                    </h3>
                    <div className="mb-space-sm text-label-md font-semibold text-on-surface">
                      Project director
                    </div>
                    <p className="text-body-sm text-on-surface-variant">
                      5 working days to resolve.
                    </p>
                  </div>
                  <div className="mt-space-md border-t border-surface-container pt-space-sm text-label-sm text-on-surface-variant">
                    Escalates on Level 1 delay
                  </div>
                </div>

                <div className="flex min-w-0 flex-col justify-between rounded-xl border border-surface-container-high bg-surface-container-lowest p-space-sm shadow-sm sm:p-space-lg">
                  <div>
                    <div className="mb-space-sm inline-flex items-center gap-1.5 rounded bg-surface-container-high px-2.5 py-1 text-label-sm font-bold text-primary">
                      Level 3
                    </div>
                    <h3 className="mb-1 font-headline text-headline-sm text-primary">
                      Chief Engineer
                    </h3>
                    <div className="mb-space-sm text-label-md font-semibold text-on-surface">
                      Chief engineer
                    </div>
                    <p className="text-body-sm text-on-surface-variant">
                      5 working days to resolve.
                    </p>
                  </div>
                  <div className="mt-space-md border-t border-surface-container pt-space-sm text-label-sm text-on-surface-variant">
                    Escalates on Level 2 delay
                  </div>
                </div>

                <div className="flex min-w-0 flex-col justify-between rounded-xl border border-error/30 bg-error-light p-space-sm shadow-sm sm:p-space-lg">
                  <div>
                    <div className="mb-space-sm inline-flex items-center gap-1.5 rounded bg-error px-2.5 py-1 text-label-sm font-bold text-on-error">
                      Final Marker
                    </div>
                    <h3 className="mb-1 font-headline text-headline-sm text-error">Breached</h3>
                    <div className="mb-space-sm text-label-md font-semibold text-on-error-container">
                      Default Breach
                    </div>
                    <p className="text-body-sm text-on-error-container">
                      If unresolved after Level 3, the grievance is marked Breached. It stays open
                      and visible.
                    </p>
                  </div>
                  <div className="mt-space-md border-t border-error/30 pt-space-sm text-label-sm font-semibold text-on-error-container">
                    Stays on the record
                  </div>
                </div>
              </div>

              <div className="mt-space-lg flex items-start gap-space-sm rounded-xl border border-surface-container bg-surface-container-low p-space-md">
                <Scale className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                <p className="text-body-sm text-on-surface-variant">
                  <strong>Note:</strong> Deadlines are always 6:00 pm. A grievance raised after 6:00
                  pm counts from the next working day. Working days skip Sundays, the 2nd and 4th
                  Saturdays, and project holidays.
                </p>
              </div>
            </section>

            <section className="border-t border-surface-container py-space-lg md:py-space-xl">
              <div className="mx-auto mb-space-md max-w-2xl text-center md:mb-space-xl">
                <span className="text-label-md font-semibold uppercase tracking-wider text-primary">
                  Stakeholder Portals
                </span>
                <h2 className="mt-1 font-headline text-display-lg tracking-tight text-primary">
                  Who It Is For
                </h2>
                <p className="mt-2 text-body-md text-on-surface-variant">
                  A single transparent register eliminating paper delays and informal negotiations.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-space-sm sm:grid-cols-3 sm:gap-space-md lg:gap-gutter">
                <div className="flex min-w-0 flex-col justify-between rounded-xl border border-surface-container-high bg-surface-container-lowest p-space-sm shadow-sm sm:p-space-lg">
                  <div>
                    <div className="mb-space-md flex h-12 w-12 items-center justify-center rounded-xl bg-surface-container text-primary">
                      <HardHat className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <h3 className="mb-1 font-headline text-headline-md text-primary">Contractors</h3>
                    <span className="mb-space-md block text-label-sm font-semibold uppercase tracking-wider text-tertiary">
                      Sharma Infra
                    </span>
                    <ul className="space-y-3 text-body-sm text-on-surface-variant">
                      <li className="flex items-start gap-2">
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <span>Submit claims</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <span>Track working-day countdowns</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <span>Receive email notifications</span>
                      </li>
                    </ul>
                  </div>
                  <div className="mt-space-md border-t border-surface-container pt-space-lg">
                    <span className="text-label-sm text-on-surface-variant">
                      Contractor Desk portal access
                    </span>
                  </div>
                </div>

                <div className="flex min-w-0 flex-col justify-between rounded-xl border border-surface-container-high bg-surface-container-lowest p-space-sm shadow-sm sm:p-space-lg">
                  <div>
                    <div className="mb-space-md flex h-12 w-12 items-center justify-center rounded-xl bg-secondary-container text-on-secondary-container">
                      <UserCheck className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <h3 className="mb-1 font-headline text-headline-md text-primary">
                      Project Officers
                    </h3>
                    <span className="mb-space-md block text-label-sm font-semibold uppercase tracking-wider text-tertiary">
                      Three levels of officers
                    </span>
                    <ul className="space-y-3 text-body-sm text-on-surface-variant">
                      <li className="flex items-start gap-2">
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <span>Centralized queue sorted by deadline</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <span>Pause clocks when requesting info</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <span>Private internal notes hidden from contractors</span>
                      </li>
                    </ul>
                  </div>
                  <div className="mt-space-md border-t border-surface-container pt-space-lg">
                    <span className="text-label-sm text-on-surface-variant">
                      Officer Queue portal access
                    </span>
                  </div>
                </div>

                <div className="flex min-w-0 flex-col justify-between rounded-xl border border-surface-container-high bg-surface-container-lowest p-space-sm shadow-sm sm:p-space-lg">
                  <div>
                    <div className="mb-space-md flex h-12 w-12 items-center justify-center rounded-xl bg-surface-container text-primary">
                      <ShieldCheck className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <h3 className="mb-1 font-headline text-headline-md text-primary">
                      Administrators
                    </h3>
                    <span className="mb-space-md block text-label-sm font-semibold uppercase tracking-wider text-tertiary">
                      Platform Governance
                    </span>
                    <ul className="space-y-3 text-body-sm text-on-surface-variant">
                      <li className="flex items-start gap-2">
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <span>Manage package assignments</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <span>Update routing tables</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <span>Configure holiday calendars</span>
                      </li>
                    </ul>
                  </div>
                  <div className="mt-space-md border-t border-surface-container pt-space-lg">
                    <span className="text-label-sm text-on-surface-variant">
                      Admin Governance access
                    </span>
                  </div>
                </div>
              </div>
            </section>

            <section className="mb-space-lg mt-space-md flex flex-col items-center justify-between gap-space-md rounded-2xl bg-primary p-space-md text-on-primary shadow-md sm:mb-space-xl sm:mt-space-lg sm:flex-row sm:gap-space-lg sm:p-space-xl">
              <div className="space-y-1 text-center sm:text-left">
                <h2 className="font-headline text-headline-lg tracking-tight text-on-primary">
                  Ready to access the grievance register?
                </h2>
                <p className="text-body-md text-on-primary/80">
                  Multi-package road & infrastructure dispute management portal.
                </p>
              </div>
              <Link
                to="/sign-in"
                className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-lg bg-surface-container-lowest px-6 py-3.5 text-label-lg text-primary shadow-sm transition-colors hover:bg-surface-container-low"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>Sign in to Desk</span>
              </Link>
            </section>
          </div>
        </div>
      </main>

      <footer className="w-full border-t border-surface-container bg-surface-container-low py-space-xl">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-space-md px-space-md text-center text-on-surface-variant sm:px-margin md:flex-row md:text-left">
          <div className="text-body-sm">Infrastructure Grievance Portal • Grievance Desk</div>
          <div className="flex items-center gap-space-sm text-label-sm">
            <span>Package 2</span>
            <span>•</span>
            <span>Grievance Desk</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
