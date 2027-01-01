import { groupCategories } from "../../lib/groups";
import type { GroupCategory } from "../../types";
import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ShieldCheck,
  Users,
  Leaf,
} from "lucide-react";
import { Brand } from "../../components/Brand";
import { Button } from "../../components/ui/button";
import { useStore } from "../../store/useStore";
import { makeGroup, validateProfile } from "../../lib/workspace";
export function Onboarding() {
  const store = useStore();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [name, setName] = useState("");
  const [groupName, setGroupName] = useState("");
  const [members, setMembers] = useState("");
  const [category, setCategory] = useState<GroupCategory>("custom");
  const [emoji, setEmoji] = useState("🏡");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (store.profile) return <Navigate to="/dashboard" replace />;
  const finish = async (withGroup: boolean) => {
    setError("");
    try {
      const clean = validateProfile(name);
      const group = withGroup
        ? makeGroup(groupName, members, emoji, store.groups.length, clean)
        : undefined;
      setBusy(true);
      await store.completeOnboarding(
        clean,
        group ? { ...group, category } : undefined,
      );
      navigate("/dashboard", { replace: true });
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not save. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="onboarding-page">
      <header>
        <Brand />
        <span>
          <ShieldCheck size={15} />
          Private. Local. Yours.
        </span>
      </header>
      <main className="onboarding-layout">
        <aside className="onboarding-story">
          <span className="launch-pill">
            <Leaf size={13} />A fresh way to share
          </span>
          <h1>
            A little less owing.
            <br />
            <em>A lot more living.</em>
          </h1>
          <p>
            Let’s make a workspace for your people, your plans, and everything
            you split along the way.
          </p>
          <div className="onboarding-steps">
            <div className={step === 1 ? "current" : "complete"}>
              <span>{step > 1 ? <Check size={17} /> : "1"}</span>
              <div>
                Your workspace<small>A name to make it yours</small>
              </div>
            </div>
            <div className={step === 2 ? "current" : ""}>
              <span>2</span>
              <div>
                Your first group<small>Your people, all together</small>
              </div>
            </div>
          </div>
          <span className="onboarding-flower" aria-hidden="true">
            ✳
          </span>
        </aside>
        <section className="onboarding-card" aria-labelledby="onboarding-title">
          <div className="eyebrow">STEP {step} OF 2</div>
          {step === 1 ? (
            <>
              <h2 id="onboarding-title">First, what should we call you?</h2>
              <p>No account needed. Just a name for your workspace.</p>
              {store.groups.length > 0 && (
                <div className="preservation-note">
                  <ShieldCheck size={17} />
                  Your existing groups, expenses, and settlements will stay
                  exactly where they are.
                </div>
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  try {
                    setName(validateProfile(name));
                    setError("");
                    setStep(2);
                  } catch (cause) {
                    setError((cause as Error).message);
                  }
                }}
              >
                <label>
                  Your name
                  <input
                    autoFocus
                    name="name"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    maxLength={60}
                    placeholder="What your friends call you"
                  />
                </label>
                <div className="onboarding-currency">
                  <span>Workspace currency</span>
                  <strong>USD · US dollar</strong>
                  <small>
                    One currency keeps your balances clear. Currency conversion
                    isn’t supported.
                  </small>
                </div>
                {error && (
                  <p className="form-error" role="alert">
                    {error}
                  </p>
                )}
                <Button type="submit">
                  Continue
                  <ArrowRight size={17} />
                </Button>
              </form>
            </>
          ) : (
            <>
              <span className="onboarding-card-icon">
                <Users size={24} />
              </span>
              <h2 id="onboarding-title">Who’s in your first group?</h2>
              <p>
                A shared home, a weekend away, or your dinner crew. Start with
                one—you can always add more.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void finish(true);
                }}
              >
                <label>
                  Group name
                  <input
                    autoFocus
                    value={groupName}
                    onChange={(e) => setGroupName(e.target.value)}
                    required
                    maxLength={50}
                    placeholder="e.g. Our apartment"
                  />
                </label>
                <label>
                  Group category
                  <select
                    value={category}
                    onChange={(e) =>
                      setCategory(e.target.value as GroupCategory)
                    }
                  >
                    {groupCategories.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="onboarding-inline">
                  <label>
                    Group icon
                    <select
                      value={emoji}
                      onChange={(e) => setEmoji(e.target.value)}
                    >
                      {["🏡", "🌴", "🍸", "🏕️", "🍕", "✈️"].map((icon) => (
                        <option key={icon}>{icon}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Friends’ names
                    <input
                      value={members}
                      onChange={(e) => setMembers(e.target.value)}
                      required
                      maxLength={1200}
                      placeholder="Sam, Morgan"
                      aria-describedby="onboarding-members-hint"
                    />
                  </label>
                </div>
                <p className="form-hint" id="onboarding-members-hint">
                  Separate names with commas. You’re included automatically. No
                  invitations are sent.
                </p>
                {error && (
                  <p className="form-error" role="alert">
                    {error}
                  </p>
                )}
                <Button type="submit" disabled={busy}>
                  {busy ? "Saving workspace…" : "Create group & continue"}
                  {!busy && <ArrowRight size={17} />}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => void finish(false)}
                >
                  {store.groups.length
                    ? "Keep my existing groups"
                    : "I’ll make a group later"}
                </Button>
              </form>
              <button
                className="back-link"
                disabled={busy}
                onClick={() => {
                  setStep(1);
                  setError("");
                }}
              >
                <ArrowLeft size={14} />
                Back to your name
              </button>
            </>
          )}
          <p className="onboarding-storage">
            <ShieldCheck size={14} />
            Saved only in this browser. You can export a backup in Settings.
          </p>
        </section>
      </main>
    </div>
  );
}
