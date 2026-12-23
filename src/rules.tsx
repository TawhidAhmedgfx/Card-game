import { L, type Lang2 } from '../shared/cards';
import type { GameId } from '../shared/table';
import { pick } from './i18n';

const R: Record<GameId, [Lang2, Lang2][]> = {
  callbridge: [
    [L('লক্ষ্য', 'Goal'), L('৪ জন, প্রত্যেকে ১৩টা তাস। যত পিট তুলবে বলেছ, কমপক্ষে তত পিট তুলতে হবে।', 'Four players, 13 cards each. Take at least as many tricks as you called.')],
    [L('তাস ফেলা', 'Playing a card'), L('তাস চেপে ধরে টেনে টেবিলের মাঝখানে ছেড়ে দাও।', 'Hold a card, drag it to the middle of the table and let go.')],
    [L('কল', 'Calling'), L('তাস দেখে বলো কয় পিট পাবে, ১ থেকে ১৩।', 'Look at your hand and call the tricks you expect, 1 to 13.')],
    [L('রঙ', 'Suits'), L('প্রথমে যে রঙ পড়বে সেই রঙ দিতে হবে। না থাকলে স্পেড দিয়ে তুরুপ করা যায়।', 'Follow the suit that was led. If you have none, you may trump with a spade.')],
    [L('বড় তাস', 'Beating'), L('এই নিয়ম চালু থাকলে, টেবিলের তাসের চেয়ে বড় তাস হাতে থাকলে সেটাই দিতে হবে।', 'With this rule on, you must beat the cards on the table if you can.')],
    [L('স্কোর', 'Score'), L('কল পূরণ হলে তত পয়েন্ট, বাড়তি প্রতি পিটে ০.১। না হলে তত পয়েন্ট কাটা।', 'Make your call to score it, plus 0.1 for each extra trick. Miss it and you lose that many.')],
  ],
  teenpatti: [
    [L('লক্ষ্য', 'Goal'), L('প্রত্যেকে ৩টা তাস। সবচেয়ে বড় হাত, অথবা শেষ পর্যন্ত যে টিকে থাকে, সে পট জেতে। শুধু পয়েন্ট, টাকা নেই।', 'Three cards each. The best hand, or the last one still in, wins the pot. Points only, no money.')],
    [L('বড় থেকে ছোট', 'High to low'), L('ট্রয় (তিনটা একই), পিওর রান, রান, কালার, জোড়া, হাই কার্ড।', 'Trail (three alike), pure sequence, sequence, colour, pair, high card.')],
    [L('ব্লাইন্ড আর চাল', 'Blind and seen'), L('তাস না দেখে খেললে ব্লাইন্ড, দেখে খেললে চাল। চালে দ্বিগুণ লাগে।', 'Play without looking and you are blind. Once you look, every bet costs double.')],
    [L('সাইড শো', 'Side show'), L('তুমি আর তোমার আগের জন দুজনেই তাস দেখে থাকলে গোপনে তুলনা চাইতে পারো। ছোট হাত প্যাক।', 'If you and the player before you have both looked, you can ask to compare in secret. The lower hand packs.')],
    [L('শো', 'Show'), L('দুজন বাকি থাকলে শো চাওয়া যায়। তখন দুজনের তাস খোলে।', 'With two players left, either can ask for a show and both hands open.')],
    [L('পট ভরলে', 'Full pot'), L('পট ১৫০০ হলে, বা কেউ বাকি সব দিলে, সবার তাস খুলে ফল হয়।', 'When the pot reaches 1500, or someone goes all in, everyone shows.')],
  ],
};
export const Rules = ({ game }: { game: GameId }) => <dl className="space-y-3">{R[game].map(([a, b], i) => <div key={i}><dt className="font-semibold">{pick(a)}</dt><dd className="leading-snug text-mute">{pick(b)}</dd></div>)}</dl>;
