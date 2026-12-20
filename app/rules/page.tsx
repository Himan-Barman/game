import Link from 'next/link';
import { Brand } from '@/components/ui';
import '../account.css';
export default function Rules() {
  return <div className="account-page">
    <header className="account-top container"><Brand/><Link href="/play/ludo">Play Ludo</Link></header>
    <main className="container" style={{maxWidth:760,paddingBlock:48}}>
      <span className="account-kicker">AT THE TABLE</span><h1>Ludo, the Bro Play way.</h1>
      <section className="account-panel">
        <h2>Get all four tokens home</h2>
        <p>Roll a six to leave your base. Choose one legal token to move the number shown on the die. A six, a capture, or bringing a token home gives you another roll. Three consecutive sixes end your turn before the third move.</p>
        <p>Land on an opponent on an unmarked square to return their token to base. Every token on a marked safe square is protected. Multiple tokens may share a square and do not create blockades.</p>
        <p>Enter your own home lane after completing the track. You need an exact roll to reach the center. Finish all four tokens to take the next place. Remaining players continue until only one remains. If any player leaves an online match, everyone returns to Home.</p>
      </section>
      <section className="account-panel">
        <h2>Five and six players</h2>
        <p>Bro Play’s six-seat board uses a 60-space circular track. Each seat starts ten spaces from the next. Every fifth space is safe, including all starting spaces. Each player has an equally long private home lane, with the finish at step 65.</p>
        <p>Two, three, and four players use the classic 52-space cross board. Two players sit opposite each other. The same capture, extra-turn, and exact-finish rules apply to every player count.</p>
      </section>
      <section className="account-panel">
        <h2>Turn timer and reconnecting</h2>
        <p>If only one piece can move, it moves automatically after the dice settles. Otherwise you have one minute per roll or move. If time runs out, the game rolls or chooses the first legal piece.</p>
        <p>Online matches continue while you reconnect. Reopen the game in the same browser to recover your room; registered players can reconnect with their account session. The time remaining on a turn is preserved. Keep one game tab open per account.</p>
        <p>Local and computer games resume after a refresh in the same tab. Choose Leave or Play Again to clear that saved match. Local practice does not contribute to account statistics.</p>
      </section>
      <section className="account-panel">
        <h2>Playing against the computer</h2>
        <p>Easy chooses a legal piece at random. Medium weighs progress, captures and safety. Hard also considers possible next rolls and replies. Every level uses the same dice odds and board rules.</p>
        <p>The server determines online dice, turns, moves and results. In every mode, your die result is decided before its animation plays.</p>
      </section>
    </main>
  </div>;
}
