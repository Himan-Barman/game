import type { ButtonHTMLAttributes, CSSProperties, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Gamepad2, type LucideIcon } from 'lucide-react';

type Tone = 'violet' | 'blue' | 'mint' | 'amber';
type ButtonVariant = 'primary' | 'secondary' | 'quiet';

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className={`ui-brand${compact ? ' ui-brand--compact' : ''}`} aria-label="Bro Play home">
      <span className="ui-brand__symbol"><Gamepad2 aria-hidden="true" size={compact ? 18 : 21} strokeWidth={2.25} /></span>
      <span className="ui-brand__word">bro<span>play</span><span className="ui-brand__period">.</span></span>
    </Link>
  );
}

export function ButtonLink({ href, children, variant = 'primary', className = '', arrow = false }: {
  href: string; children: ReactNode; variant?: ButtonVariant; className?: string; arrow?: boolean;
}) {
  return <Link href={href} className={`ui-button ui-button--${variant} ${className}`.trim()}>{children}{arrow && <ArrowRight aria-hidden="true" size={18} />}</Link>;
}

export function Button({ children, variant = 'primary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
}) {
  return <button {...props} className={`ui-button ui-button--${variant} ${className}`.trim()}>{children}</button>;
}

export function Eyebrow({ children, dot = false }: { children: ReactNode; dot?: boolean }) {
  return <span className="ui-eyebrow">{dot && <span className="ui-eyebrow__dot" aria-hidden="true" />}{children}</span>;
}

export function SectionHeading({ eyebrow, title, description, index }: {
  eyebrow: string; title: ReactNode; description?: string; index?: string;
}) {
  return <div className="ui-section-heading"><div><Eyebrow>{eyebrow}</Eyebrow><h2>{title}</h2>{description && <p>{description}</p>}</div>{index && <span className="ui-section-heading__index" aria-hidden="true">{index}</span>}</div>;
}

export function Badge({ children, tone = 'violet' }: { children: ReactNode; tone?: Tone }) {
  return <span className={`ui-badge ui-badge--${tone}`}>{children}</span>;
}

export function ModeCard({ icon: Icon, title, description, href, tone, number }: {
  icon: LucideIcon; title: string; description: string; href: string; tone: Tone; number: string;
}) {
  return <Link href={href} className={`ui-mode-card ui-mode-card--${tone}`}>
    <span className="ui-mode-card__top"><span className="ui-mode-card__icon"><Icon size={23} strokeWidth={1.8} aria-hidden="true" /></span><span className="ui-mode-card__number">{number}</span></span>
    <span className="ui-mode-card__bottom"><span><strong>{title}</strong><small>{description}</small></span><ArrowUpRight size={20} aria-hidden="true" /></span>
  </Link>;
}

type GameCardProps = { game: 'ludo' | 'chess' | 'carrom'; title: string; subtitle: string; href?: string };
export function GameCard({ game, title, subtitle, href }: GameCardProps) {
  const content = <>
    <span className="ui-game-card__visual" aria-hidden="true">
      {game === 'ludo' ? <span className="ui-game-card__dice"><i /><i /><i /><i /><i /></span> : game === 'chess' ? <span className="ui-game-card__glyph">♞</span> : <span className="ui-game-card__carrom"><i /><i /><i /></span>}
    </span>
    <span className="ui-game-card__footer"><Badge tone={game === 'ludo' ? 'mint' : 'blue'}>{game === 'ludo' ? 'PLAY NOW' : 'COMING LATER'}</Badge><strong>{title}</strong><small>{subtitle}</small></span>
    {href && <span className="ui-game-card__arrow"><ArrowUpRight size={20} aria-hidden="true" /></span>}
  </>;
  const cls = `ui-game-card ui-game-card--${game}`;
  return href ? <Link href={href} className={cls}>{content}</Link> : <div className={cls} aria-label={`${title}, coming later`}>{content}</div>;
}

export function Field({ label, htmlFor, hint, children }: { label: string; htmlFor?: string; hint?: string; children: ReactNode }) {
  return <div className="ui-field"><label htmlFor={htmlFor}>{label}</label>{children}{hint && <p>{hint}</p>}</div>;
}

export function TextInput({ className = '', ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`ui-input ${className}`.trim()} />;
}

export function SelectInput({ className = '', children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`ui-input ui-select ${className}`.trim()}>{children}</select>;
}

export function PlayerAvatar({ name, color, size = 'md', photo, className = '' }: { name: string; color: string; size?: 'sm' | 'md'; photo?: string; className?: string }) {
  const image=photo?.startsWith('data:image/webp;')||photo?.startsWith('/api/players/avatar?')?photo:null;
  return <span className={`ui-avatar ui-avatar--${size} ${className}`.trim()} style={{ '--avatar-color': color } as CSSProperties} aria-hidden="true">{name.slice(0, 1).toUpperCase()}{image&&<img key={image} src={image} alt="" onError={event=>{event.currentTarget.hidden=true;}}/>}</span>;
}
