import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowRight, ArrowUpRight, Check, CreditCard, Gift, MoveUpRight, Plane, ScanLine, ShieldCheck, Sparkles, Utensils, Wallet } from 'lucide-react';
import { Brand } from '../components/ui.jsx';
import './landing.css';
const previews = {
  Travel: {
    icon: Plane,
    name: 'Your next getaway',
    total: 300,
    used: 120,
    image: 'flight'
  },
  Dining: {
    icon: Utensils,
    name: 'Dinner is on your card',
    total: 120,
    used: 38,
    image: 'dining'
  },
  Gifts: {
    icon: Gift,
    name: 'A little something extra',
    total: 100,
    used: 25,
    image: 'gift'
  }
};
function CardSculpture() {
  const scene = useRef(null);
  function tilt(event) {
    if (event.pointerType !== 'mouse') return;
    const bounds = event.currentTarget.getBoundingClientRect();
    scene.current.style.setProperty('--tilt-x', ((event.clientY - bounds.top) / bounds.height - 0.5) * -10 + 'deg');
    scene.current.style.setProperty('--tilt-y', ((event.clientX - bounds.left) / bounds.width - 0.5) * 12 + 'deg');
  }
  function reset() {
    scene.current.style.setProperty('--tilt-x', '0deg');
    scene.current.style.setProperty('--tilt-y', '0deg');
  }
  return <div className="card-scene" ref={scene} onPointerMove={tilt} onPointerLeave={reset} aria-label="Interactive three-dimensional ValueLens card illustration">
    <div className="scene-grid" />
    <div className="scene-orbit orbit-one" /><div className="scene-orbit orbit-two" />
    <div className="scene-floor" />
    <div className="sculpture">
      <div className="sculpt-card card-back"><span>More possibilities.</span><Sparkles size={38} /></div>
      <div className="sculpt-card card-mid"><span>Everyday, upgraded.</span><Plane size={40} /></div>
      <div className="sculpt-card card-front">
        <div className="sculpt-top"><span>ValueLens</span><span className="contactless">)))</span></div>
        <div className="card-chip"><i /><i /><i /></div>
        <div className="sculpt-word">Make it<br />worth more.</div>
        <div className="sculpt-bottom"><span>YOUR EVERYDAY ADVANTAGE</span><span>•••• 2048</span></div>
      </div>
    </div>
    <div className="scene-coin coin-one"><Gift size={28} strokeWidth={1.6} /></div>
    <div className="scene-coin coin-two"><Plane size={26} strokeWidth={1.6} /></div>
    <div className="scene-note"><span className="note-check"><Check size={15} /></span><div><strong>There’s more in your card.</strong><span>Let’s find it together.</span></div></div>
    <span className="scene-caption">A fresh perspective on your cards</span>
  </div>;
}
export function Landing({
  signedIn
}) {
  const [category, setCategory] = useState('Travel');
  const current = previews[category];
  const Icon = current.icon;
  const start = signedIn ? '/overview' : '/signup';
  const authPath = signedIn ? '/overview' : '/signin';
  function scrollToSection(sectionId) {
    return event => {
      event.preventDefault();
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
    };
  }
  return <div className="landing">
    <a className="skip-link" href="#landing-content" onClick={event => {
      event.preventDefault();
      document.getElementById('landing-content').focus();
    }}>Skip to content</a>
    <header className="landing-nav">
      <Link to="/" aria-label="ValueLens home"><Brand /></Link>
      <nav aria-label="Website navigation"><a href="#features" onClick={scrollToSection('features')}>The perks</a><a href="#how-it-works" onClick={scrollToSection('how-it-works')}>How it works</a></nav>
      <div className="landing-nav-actions"><Link className="landing-login" to={authPath}>{signedIn ? 'Dashboard' : 'Log in'}<ArrowUpRight size={15} /></Link><Link to={start} className="landing-button small">{signedIn ? 'Open app' : 'Get started'}<ArrowUpRight size={16} /></Link></div>
    </header>
    <main id="landing-content" tabIndex={-1}>
      <section className="landing-hero">
        <div className="hero-copy">
          <p className="landing-eyebrow"><span /> YOUR CARDS. FULL POTENTIAL.</p>
          <h1>More life.<br />In every <span>card.</span></h1>
          <p className="hero-description">The trip. The dinner. The little upgrades.<br className="desktop-break" /> Find the benefits hiding in your wallet and make every card count.</p>
          <Link to={start} className="landing-button">{signedIn ? 'Explore my benefits' : 'Find my card’s potential'}<ArrowUpRight size={19} /></Link>
          <p className="hero-footnote"><ShieldCheck size={15} /> Start with your card name and last four digits.</p>
        </div>
        <CardSculpture />
        <a href="#features" onClick={scrollToSection('features')} className="hero-scroll"><span>A LITTLE LESS GUESSWORK. A LOT MORE VALUE.</span><ArrowDown size={18} /></a>
      </section>
      <div className="landing-perk-strip" aria-label="Benefits you can track"><span><Plane />Travel credits</span><span><Utensils />Dining perks</span><span><Wallet />Lounge access</span><span><Gift />Reward discovery</span><span><ShieldCheck />Purchase protection</span></div>
      <section className="landing-section" id="features">
        <div className="section-intro"><p className="landing-eyebrow">LESS LEFT ON THE TABLE</p><h2>Your wallet has<br /><span>main character energy.</span></h2><p>Bring your cards, purchases, and perks into one place. See what you’ve used, what’s waiting, and what resets next.</p></div>
        <div className="landing-bento">
          <article className="perk-explorer">
            <div className="explorer-image"><img src={'/rewards/' + current.image + '.jpg'} alt="" loading="lazy" /><span><Icon size={15} /> {category} benefits</span></div>
            <div className="explorer-body"><p className="landing-eyebrow">A PEEK AT THE POSSIBILITIES</p><h3>{current.name}</h3><div className="explorer-tabs" role="group" aria-label="Explore example benefits">{Object.keys(previews).map(name => <button key={name} type="button" aria-pressed={category === name} onClick={() => setCategory(name)}>{name}</button>)}</div><div className="explorer-balance"><span>Available benefit value</span><strong>${current.total - current.used}<small> / ${current.total}</small></strong></div><progress aria-label="Example benefit use" value={current.used} max={current.total} /><p className="explorer-disclaimer">Illustrative values. Your portfolio uses the rules for your selected cards.</p></div>
          </article>
          <article className="landing-insight"><div className="feature-heading"><ScanLine size={22} /><span>THE WHOLE PICTURE</span></div><h3>Less spreadsheet.<br />More perspective.</h3><p>Turn your transaction history into a clear view of your card’s benefits.</p><div className="mini-chart" aria-hidden="true">{[28, 43, 35, 67, 56, 90, 76, 110, 96, 138].map((height, index) => <i key={index} style={{
                height
              }} />)}<span>More of your card, put to use.</span></div><Link to={start}>See my overview <ArrowUpRight size={18} /></Link></article>
          <article className="landing-reminder"><div className="reminder-symbol"><Sparkles size={29} /></div><div><h3>Perks have a clock.<br />Stay one step ahead.</h3><p>Keep an eye on reset dates, unused credits, and your next opportunity.</p></div><Link to={start} aria-label="Explore benefit recommendations"><ArrowUpRight size={22} /></Link></article>
        </div>
      </section>
      <section className="landing-how landing-section" id="how-it-works">
        <div className="section-intro"><p className="landing-eyebrow">FROM WALLET TO WHAT’S NEXT</p><h2>Good things.<br /><span>Three simple moves.</span></h2></div>
        <div className="landing-steps">{[[CreditCard, 'Bring your cards', 'Pick your cards from the catalog. Add a nickname and the last four digits to keep them organized.'], [ScanLine, 'Add your everyday', 'Log a purchase or import a statement CSV. ValueLens matches activity against the catalog’s benefit rules.'], [MoveUpRight, 'Make your next move', 'Explore unused benefits, record lounge visits, and track your progress. Try reward ideas in the demo claims catalog.']].map(([StepIcon, title, description]) => <article key={title}><div className="step-icon"><StepIcon size={26} /></div><h3>{title}</h3><p>{description}</p></article>)}</div>
      </section>
      <section className="landing-cta"><div className="cta-orbit" /><p className="landing-eyebrow">YOUR NEXT LITTLE UPGRADE</p><h2>It’s already<br />in your wallet.</h2><Link to={start} className="landing-button">{signedIn ? 'Open my dashboard' : 'Let’s find it'}<ArrowUpRight size={20} /></Link><p>Card catalog values are estimates. Offers in Claims are simulated.</p></section>
    </main>
    <footer className="landing-footer"><Link to="/"><Brand /></Link><p>A clearer view of what your cards can do.</p><Link to={authPath}>{signedIn ? 'My dashboard' : 'Sign in'}<ArrowRight size={15} /></Link><span>© {new Date().getFullYear()} ValueLens</span></footer>
  </div>;
}
