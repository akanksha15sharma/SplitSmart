import { Leaf, ArrowRight, Check } from "lucide-react";
import { Button } from "../../components/ui/button";
export function WelcomeBanner({
  onCreateGroup,
}: {
  onCreateGroup: () => void;
}) {
  return (
    <section className="hero-banner">
      <div className="hero-copy">
        <div className="pill">
          <Leaf size={13} /> LESS MATH, MORE MEMORIES
        </div>
        <h2>
          Life’s better when
          <br />
          you split it together.
        </h2>
        <p>
          From everyday coffee to your next big adventure.
          <br />
          Keep the moments. We’ll keep the balance.
        </p>
        <Button variant="outline" onClick={onCreateGroup}>
          Start a new group
          <ArrowRight size={16} />
        </Button>
      </div>
      <div className="hero-art" aria-hidden="true">
        <div className="orbit orbit-one" />
        <div className="orbit orbit-two" />
        <div className="art-star">✳</div>
        <div className="art-small-star">✦</div>
        <div className="receipt-art">
          <span className="receipt-brand">THE GOOD TIMES</span>
          <span className="receipt-line" />
          <div>
            <span>Good company</span>
            <span>✓</span>
          </div>
          <div>
            <span>Great memories</span>
            <span>✓</span>
          </div>
          <div>
            <span>Awkward math</span>
            <span>0.00</span>
          </div>
          <span className="receipt-line" />
          <strong>
            Perfectly split <span>♡</span>
          </strong>
          <small>THANKS FOR MAKING MEMORIES</small>
        </div>
        <div className="floating-badge">
          <span className="check-circle">
            <Check size={18} />
          </span>
          <div>
            All squared up<small>That’s a good feeling.</small>
          </div>
        </div>
        <div className="coin coin-one">$</div>
        <div className="coin coin-two">$</div>
      </div>
    </section>
  );
}
