import { L, type Lang2 } from '../shared/cards';
import type { PlayId } from '../shared/protocol';
import { pick } from './i18n';

const R: Record<Exclude<PlayId, 'jhor'>, [Lang2, Lang2][]> = {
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
  twentynine: [
    [L('লক্ষ্য', 'Goal'), L('৪ জন, সামনের জন তোমার সঙ্গী। ৮টা করে তাস। যত ডাকবে, দুজনে মিলে কমপক্ষে তত পয়েন্ট তুলতে হবে।', 'Four players, partners sit across. Eight cards each. The side that bids must take at least that many points.')],
    [L('তাসের জোর', 'Card order'), L('বড় থেকে ছোট: J, 9, A, 10, K, Q, 8, 7।', 'High to low: J, 9, A, 10, K, Q, 8, 7.')],
    [L('পয়েন্ট', 'Points'), L('J ৩, 9 ২, A ১, 10 ১। শেষ পিটে আরও ১। মোট ২৯।', 'Jack 3, nine 2, ace 1, ten 1, and 1 for the last trick. 29 in all.')],
    [L('ডাক', 'Bidding'), L('৪টা তাস দেখে ১৬ থেকে ২৮ পর্যন্ত ডাক, বা পাস। যে জেতে সে লুকিয়ে রঙ ঠিক করে, তারপর বাকি ৪টা তাস আসে।', 'After four cards you bid 16 to 28 or pass. The winner secretly picks the trump, then the other four cards come.')],
    [L('রঙ দেখা', 'Showing the trump'), L('প্রথমে যে রঙ পড়েছে সেটা তোমার কাছে না থাকলে লুকানো রঙ দেখতে চাইতে পারো। চাইলে তখন ওই রঙ দিতে হবে, যদি থাকে।', 'If you cannot follow suit you may ask to see the trump. If you ask, you must then play a trump when you have one.')],
    [L('জোড়া', 'Pair'), L('রঙের K আর Q একসাথে থাকলে ডাকের লক্ষ্য ৪ কমে, বা ওদের ৪ বাড়ে। নিজে থেকেই হিসাব হয়।', 'King and queen of trumps in one hand move the target by 4. It is counted for you.')],
    [L('স্কোর', 'Score'), L('ডাক পূরণ হলে তোমাদের ১, না হলে ওদের ১।', 'Make the bid for 1 game point, fail and the other side gets it.')],
  ],
  marriage: [
    [L('লক্ষ্য', 'Goal'), L('২১টা করে তাস, ৩ প্যাক। সব তাস ৩টার গ্রুপে সাজিয়ে সবার আগে দেখাও।', 'Twenty-one cards each from three decks. Sort them all into groups of three and show first.')],
    [L('একটা পালা', 'Your turn'), L('স্টক বা খোলা তাস থেকে একটা তোলো, তারপর একটা ফেলো।', 'Take one card from the deck or the open pile, then throw one away.')],
    [L('জোকার দেখা', 'Seeing the joker'), L('আগে ৩টা খাঁটি গ্রুপ লাগবে: একই রঙের পরপর ৩টা, বা হুবহু একই ৩টা তাস। নামালে লুকানো জোকার দেখতে পাবে।', 'First you need three pure groups: three in a row of one suit, or three identical cards. Lay them down to see the hidden joker.')],
    [L('জোকার', 'Jokers'), L('জোকারের নম্বরের সব তাস, আর ওর রঙের ঠিক উপরের ও নিচের তাস যেকোনো তাসের জায়গায় বসে।', "Every card of the joker's rank, plus the card above and below it in its own suit, can stand in for anything.")],
    [L('মাল', 'Maal'), L('জোকারের তাস হাতে থাকলে বাড়তি পয়েন্ট। যত বেশি মাল, তত লাভ, হারলেও।', 'Joker cards in your hand are worth bonus points, even if you lose.')],
    [L('স্কোর', 'Score'), L('যে জোকার দেখেছে সে হারলে ৩, না দেখলে ১০ পয়েন্ট দেয়, সাথে মালের হিসাব।', 'Losers pay the winner 3 points, or 10 if they never saw the joker, plus the difference in maal.')],
  ],
  rummy: [
    [L('লক্ষ্য', 'Goal'), L('১৩টা করে তাস, ২ প্যাক। সব তাস সিকোয়েন্স আর সেটে সাজিয়ে সবার আগে দেখাও।', 'Thirteen cards each from two decks. Sort them into sequences and sets and show first.')],
    [L('একটা পালা', 'Your turn'), L('স্টক বা খোলা তাস থেকে একটা তোলো, তারপর একটা ফেলো।', 'Take one card from the deck or the open pile, then throw one away.')],
    [L('সিকোয়েন্স', 'Sequences'), L('একই রঙের পরপর ৩ বা বেশি তাস। কমপক্ষে ২টা লাগবে, একটা জোকার ছাড়া।', 'Three or more in a row of one suit. You need at least two, one of them without a joker.')],
    [L('সেট', 'Sets'), L('একই নম্বরের আলাদা রঙের ৩ বা ৪টা তাস।', 'Three or four cards of the same rank in different suits.')],
    [L('জোকার', 'Joker'), L('খোলা জোকারের নম্বরের সব তাস যেকোনো তাসের জায়গায় বসে।', "All cards of the joker's rank can stand in for any card.")],
    [L('ড্রপ', 'Dropping'), L('তাস খারাপ হলে ছেড়ে দাও: প্রথম চালের আগে ২০, পরে ৪০ পয়েন্ট।', 'With a bad hand you can drop: 20 points before your first move, 40 later.')],
    [L('স্কোর', 'Score'), L('হারলে না-মেলা তাসের পয়েন্ট যায়, সর্বোচ্চ ৮০। J, Q, K, A ১০ করে।', 'Losers pay for cards that are not in groups, 80 at most. J, Q, K and A are 10 each.')],
  ],
  bridge: [
    [L('লক্ষ্য', 'Goal'), L('৪ জন, সামনের জন তোমার সঙ্গী। ১৩টা করে তাস। আগে ডাক, তারপর সেই ডাকের পিট তুলতে হবে।', 'Four players, partners sit across, 13 cards each. First you bid, then you take the tricks you promised.')],
    [L('ডাক', 'Bidding'), L('ডাক ১ মানে ৬+১ = ৭ পিট। রঙের ক্রম: ক্লাব, ডায়মন্ড, হার্ট, স্পেড, নো ট্রাম্প। আগের ডাকের চেয়ে বড় ডাকতে হবে, বা পাস।', 'A bid of 1 means 6 + 1 = 7 tricks. Suits rank clubs, diamonds, hearts, spades, no trump. Bid higher than the last bid, or pass.')],
    [L('ডামি', 'Dummy'), L('ডাক যে জেতে তার সঙ্গীর তাস সবার সামনে খোলে। দুই হাতই ডাকদার খেলে।', "The bidder's partner lays their cards open. The bidder plays both hands.")],
    [L('রঙ', 'Following suit'), L('প্রথমে যে রঙ পড়ে সেটা দিতে হবে। না থাকলে রঙ দিয়ে কাটতে পারো বা অন্য তাস দাও।', 'Follow the suit that was led. If you have none, trump it or throw anything.')],
    [L('ডাবল', 'Doubling'), L('ওরা পারবে না মনে হলে ডাবল দাও। তখন লাভ আর ক্ষতি দুটোই বাড়ে।', 'If you think they will fail, double. Gains and losses both grow.')],
    [L('স্কোর', 'Score'), L('পূরণ হলে ডাকের পয়েন্ট আর বোনাস। না হলে প্রতি কম পিটে ওরা ৫০ পায়।', 'Make it for trick points and a bonus. Fail and the other side gets 50 for each missing trick.')],
  ],
  solitaire: [
    [L('লক্ষ্য', 'Goal'), L('চার রঙের তাস টেক্কা থেকে সাহেব পর্যন্ত উপরের চার ঘরে তোলো।', 'Send all four suits home, from ace to king.')],
    [L('সাজানো', 'Building'), L('নিচের সারিতে লাল-কালো পাল্টাপাল্টি করে ছোট হতে থাকবে, যেমন কালো ৯-এর উপর লাল ৮।', 'In the columns, build down in alternating colours: a red 8 goes on a black 9.')],
    [L('খালি ঘর', 'Empty column'), L('খালি সারিতে শুধু সাহেব রাখা যায়।', 'Only a king can go into an empty column.')],
    [L('চাল', 'Moving'), L('তাস টেনে নাও, বা একবার চাপলেই ভালো জায়গায় চলে যাবে।', 'Drag a card, or just tap it and it goes to the best place.')],
    [L('আটকে গেলে', 'Stuck?'), L('হিন্ট চাপো। প্রতিটা খেলাই মেলানো সম্ভব।', 'Tap hint. Every deal can be solved.')],
  ],
};
export const Rules = ({ game }: { game: Exclude<PlayId, 'jhor'> }) => <dl className="space-y-3">{R[game].map(([a, b], i) => <div key={i}><dt className="font-semibold">{pick(a)}</dt><dd className="leading-snug text-mute">{pick(b)}</dd></div>)}</dl>;
