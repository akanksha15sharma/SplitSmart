import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ShieldCheck,
  Users,
  Receipt,
  ArrowLeftRight,
  LockKeyhole,
  Sun,
  Moon,
  Leaf,
  Download,
  Heart,
} from "lucide-react";
import { Brand } from "../../components/Brand";
import { Button } from "../../components/ui/button";
import { useStore } from "../../store/useStore";
export function Landing({
  dark,
  onTheme,
}: {
  dark: boolean;
  onTheme: () => void;
}) {
  const { profile, groups } = useStore();
  const destination = profile ? "/dashboard" : "/onboarding";
  const cta = profile ? "Open your workspace" : "Get started for free";
  return (
    <div className="marketing-page">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <header className="marketing-header">
        <Brand />
        <nav aria-label="Main navigation">
          <a href="#features">Why SplitSmart</a>
          <a href="#how-it-works">How it works</a>
          <a href="#questions">FAQs</a>
        </nav>
        <div className="marketing-actions">
          <button
            className="theme-toggle"
            aria-label={dark ? "Use light theme" : "Use dark theme"}
            onClick={onTheme}
          >
            {dark ? <Sun size={19} /> : <Moon size={19} />}
          </button>
          <Button asChild>
            <Link to={destination}>
              {profile ? "Your workspace" : "Get started"}
              <ArrowUpRight size={15} />
            </Link>
          </Button>
        </div>
      </header>
      <main id="main-content" className="marketing-main">
        <section className="landing-hero">
          <div className="landing-copy">
            <span className="launch-pill">
              <span />
              Shared expenses. Clear friendships.
            </span>
            <h1>
              Share the good times.
              <br />
              <em>Leave the math to us.</em>
            </h1>
            <p>
              Trips, dinners, and everyday life together. Keep track of what you
              spend, see who owes what, and settle up without the awkward
              conversation.
            </p>
            <div className="hero-actions">
              <Button asChild>
                <Link to={destination}>
                  {cta}
                  <ArrowRight size={18} />
                </Link>
              </Button>
              <a className="how-link" href="#how-it-works">
                See how it works
                <ChevronDown size={16} />
              </a>
            </div>
            <div className="hero-reassurance">
              <span>
                <Check size={14} />
                No sign-up
              </span>
              <span>
                <Check size={14} />
                No subscription
              </span>
              <span>
                <Check size={14} />
                Your data stays yours
              </span>
            </div>
            {!profile && groups.length > 0 && (
              <p className="existing-workspace-note">
                Your saved workspace is here. Add your name to pick up where you
                left off.
              </p>
            )}
          </div>
          <div
            className="landing-art"
            aria-label="SplitSmart connects your people, shared expenses, and clear balances"
          >
            <div className="art-grid" />
            <span className="art-petal petal-one">✳</span>
            <span className="art-petal petal-two">✳</span>
            <div className="art-main-card">
              <span className="art-card-kicker">
                <span className="brand-mark">
                  <ArrowLeftRight size={19} />
                </span>
                A little more together
              </span>
              <div className="art-people">
                <span>
                  <Users size={27} />
                </span>
                <span>
                  <Heart size={27} />
                </span>
                <span>
                  <Leaf size={27} />
                </span>
              </div>
              <h2>
                Your people.
                <br />
                One clear picture.
              </h2>
              <div className="art-flow">
                <span>
                  <Receipt size={17} />
                  Add an expense
                </span>
                <span>
                  <ArrowLeftRight size={17} />
                  Split it fairly
                </span>
                <span>
                  <Check size={17} />
                  Settle with confidence
                </span>
              </div>
              <div className="art-card-footer">
                <LockKeyhole size={13} />
                Private by design
              </div>
            </div>
            <div className="art-floating-note">
              <span className="check-circle">
                <ShieldCheck size={20} />
              </span>
              <div>
                Less figuring it out.<small>More being there.</small>
              </div>
            </div>
          </div>
        </section>
        <section className="promise-strip" aria-label="Product principles">
          <span>
            <ShieldCheck size={20} />
            Private by default
          </span>
          <span>
            <Users size={20} />
            Built around your people
          </span>
          <span>
            <ArrowLeftRight size={20} />
            Every cent accounted for
          </span>
          <span>
            <Download size={20} />
            Take your data with you
          </span>
        </section>
        <section id="features" className="marketing-section">
          <div className="marketing-section-heading">
            <div>
              <span className="eyebrow">ROOM FOR THE GOOD STUFF</span>
              <h2>
                Small expenses.
                <br />A lot less to think about.
              </h2>
            </div>
            <p>
              Everything you need to share spending.
              <br />
              Nothing that gets in the way of living.
            </p>
          </div>
          <div className="feature-grid">
            {[
              {
                icon: Users,
                title: "A place for every plan",
                text: "Create a group for your home, your next trip, or your regular dinner crew. Keep each group’s expenses and balances together.",
                tone: "sage",
              },
              {
                icon: Receipt,
                title: "Add it. Split it. Done.",
                text: "Record who paid and who joined in. Equal shares and leftover cents are calculated for you, with every expense easy to edit.",
                tone: "peach",
              },
              {
                icon: ArrowLeftRight,
                title: "Know where you stand",
                text: "See what you owe and what’s owed to you. Record payments you’ve made and watch your balances update.",
                tone: "lavender",
              },
            ].map((f) => (
              <article className="feature-card" key={f.title}>
                <span className={`feature-icon ${f.tone}`}>
                  <f.icon size={25} />
                </span>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </article>
            ))}
          </div>
        </section>
        <section id="how-it-works" className="marketing-section how-section">
          <div className="marketing-section-heading">
            <div>
              <span className="eyebrow">A LIGHTER WAY TO SPLIT</span>
              <h2>
                From “I’ll get this”
                <br />
                to “we’re all good.”
              </h2>
            </div>
            <Button variant="outline" asChild>
              <Link to={profile ? "/groups" : destination}>
                {profile ? "See your groups" : "Make your first group"}
                <ArrowRight size={16} />
              </Link>
            </Button>
          </div>
          <ol className="steps-grid">
            {[
              {
                title: "Make it yours",
                text: "Add your name and create a group with the people you share expenses with.",
              },
              {
                title: "Keep the little things together",
                text: "Add an expense, choose who paid, and select everyone who should share it.",
              },
              {
                title: "Close the loop",
                text: "See the balance. Pay each other your usual way, then record the settlement.",
              },
            ].map((s, i) => (
              <li key={s.title}>
                <span className="step-number">0{i + 1}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
        </section>
        <section className="privacy-callout">
          <span className="privacy-icon">
            <LockKeyhole size={32} />
          </span>
          <div>
            <span className="eyebrow">YOUR LIFE. YOUR LEDGER.</span>
            <h2>A private corner of the internet.</h2>
            <p>
              Your workspace lives in your browser, on this device. No account
              to create, no expenses uploaded to a server. Export your data
              whenever you need a copy.
            </p>
          </div>
          <span className="privacy-flower" aria-hidden="true">
            ✳
          </span>
        </section>
        <section id="questions" className="marketing-section faq-section">
          <div>
            <span className="eyebrow">GOOD QUESTIONS</span>
            <h2>
              A few things
              <br />
              worth knowing.
            </h2>
          </div>
          <div className="faq-list">
            {[
              {
                q: "Is SplitSmart really free?",
                a: "Yes. All the features here are available without a subscription or account.",
              },
              {
                q: "Can my friends see my workspace?",
                a: "This version is a personal, local ledger. Group members are labels on your device, and no invitations or shared links are sent. You can export expenses to share a copy.",
              },
              {
                q: "Does SplitSmart send payments?",
                a: "No. Pay friends using your preferred payment method, then record the payment in SplitSmart to update the balance.",
              },
              {
                q: "What happens if I clear my browser data?",
                a: "Your workspace is stored in this browser’s IndexedDB. Clearing site data or losing this device removes access to it. Download a workspace backup in Settings and restore it on another device.",
              },
              {
                q: "What currency can I use?",
                a: "SplitSmart currently tracks expenses in US dollars (USD). It does not convert currencies.",
              },
            ].map((f) => (
              <details key={f.q}>
                <summary>
                  {f.q}
                  <PlusIcon />
                </summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="landing-final-cta">
          <span className="eyebrow">LESS MATH. MORE MEMORIES.</span>
          <h2>
            Make room for
            <br />
            <em>your next good thing.</em>
          </h2>
          <Button asChild>
            <Link to={destination}>
              {cta}
              <ArrowRight size={18} />
            </Link>
          </Button>
          <p>Your workspace starts empty. Your story fills it.</p>
        </section>
      </main>
      <footer className="marketing-footer">
        <Brand />
        <span>Made for the moments that matter.</span>
        <a href="#questions">
          Questions? Start here
          <ArrowUpRight size={14} />
        </a>
      </footer>
    </div>
  );
}
function PlusIcon() {
  return (
    <span className="faq-plus" aria-hidden="true">
      +
    </span>
  );
}
