// The talking auto drivers: who they are and what they say.
// Pure data (no browser APIs), so the server (api/_lib/tasks.js), the clip generator (scripts/generate-voices.mjs)
// and the tests can import it too.
//
// Every line is [subtitle, tts]:
//   subtitle: what the speech bubble shows, Kannada written in English letters (easy to read for every player)
//   tts:      what the voice model reads, Kannada words in Kannada script and English words in English, because
//             Sarvam's Bulbul model pronounces native script far better than romanised Kannada
// Mix: roughly 40% Kannada, 60% Bengaluru English. The Kannada is everyday spoken Bengaluru Kannada, not textbook.
// A native speaker should read the lines aloud before final recording (see docs/VOICE.md).

export const DRIVERS = {
  ravi: { name: 'Rowdy Ravi', short: 'Ravi', persona: 'ravi',
    brief: 'Young, energetic, loud and competitive. Overconfident, aggressive, always looking for a challenge. Short punchy sentences, teases the player, calls them maga or guru.',
    examples: ['Yen maga, ishtena ninna speed?', 'Escape aagakke try maadbeda!', 'Bengaluru roads are mine, boss!'] },
  manju: { name: 'Meter Manju', short: 'Manju', persona: 'manju',
    brief: 'Slightly older, sarcastic and street-smart. Obsessed with fares, meters, repair costs and money. Turns every event into a fare or a bill.',
    examples: ['Meter haakidini boss, double charge!', 'One and a half, guru. No bargaining!', 'Cash or UPI, boss?'] },
  shivu: { name: 'Silent Shivu', short: 'Shivu', persona: 'shivu',
    brief: 'Deep, composed, slow and calculated. Strategic, observant and quietly intimidating. Very few words, often points out that he has noticed the player\'s habits.',
    examples: ['Same route again, maga?', 'Nange gothittu. You always come this way.', 'This time, escape illa.'] },
  thimma: { name: 'Traffic Thimma', short: 'Thimma', persona: 'thimma',
    brief: 'Fast-talking, impatient and dramatic. Constantly complains about traffic, road conditions and other drivers\' lane discipline.',
    examples: ['Side kodi, guru!', 'Indicator haakappa!', 'Yenappa, road nim appandaa?'] },
  chandra: { name: 'Chai Chandra', short: 'Chandra', persona: 'chandra',
    brief: 'Friendly, relaxed, mischievous and cheerful. Loves chai and jokes, laughs a lot (hehe), attacks when you least expect it.',
    examples: ['First one chai, then full fight!', 'Sakkath boost, maga!', 'Swalpa chill maadu, guru!'] },
};
export const DRIVER_IDS = Object.keys(DRIVERS);

// The gameplay events a driver reacts to. Priority 1 = chatter, 2 = reaction, 3 = big moment, 4 = must play.
export const EVENTS = {
  start: 2, chase: 1, escape: 2, hit: 2, hurt: 2, lowhp: 2, ko_player: 3, ko_self: 3, respawn: 1, pickup: 1, item: 1,
  slip: 2, cow: 1, crash: 1, predict: 2, route: 3, caught: 3, fact: 2, player_won: 4, player_lost: 4,
};

const L = {
  ravi: {
    start: [['Yen maga, ready-aa? Bengaluru roads are mine, boss!', 'ಏನ್ ಮಗಾ, ready ಆ? Bengaluru roads are mine, boss!'], ['Come on guru, show me what you\'ve got!', 'Come on ಗುರು, show me what you\'ve got!']],
    chase: [['Yen maga, ishtena ninna speed?', 'ಏನ್ ಮಗಾ, ಇಷ್ಟೇನಾ ನಿನ್ನ speed?'], ['Escape aagakke try maadbeda!', 'Escape ಆಗೋಕೆ try ಮಾಡ್ಬೇಡ!']],
    escape: [['Ayyo, lucky escape maga!', 'ಅಯ್ಯೋ, lucky escape ಮಗಾ!'], ['Odu odu! Next time sigthiya!', 'ಓಡು ಓಡು! Next time ಸಿಗ್ತೀಯಾ!']],
    hit: [['Thago! Full power hit, guru!', 'ತಗೋ! Full power hit, ಗುರು!'], ['Ishtu saaka, maga? Innondu beka?', 'ಇಷ್ಟು ಸಾಕಾ, ಮಗಾ? ಇನ್ನೊಂದು ಬೇಕಾ?']],
    hurt: [['Ayyo! Who taught you that, maga?', 'ಅಯ್ಯೋ! Who taught you that, ಮಗಾ?'], ['Ondu hit ashte, I\'m still coming!', 'ಒಂದು hit ಅಷ್ಟೇ, I\'m still coming!']],
    lowhp: [['Smoke barthide maga, one more hit only!', 'Smoke ಬರ್ತಿದೆ ಮಗಾ, one more hit only!'], ['Garage-ge hogu guru, game over aagatte!', 'Garage ಗೆ ಹೋಗು ಗುರು, game over ಆಗುತ್ತೆ!']],
    ko_player: [['Game over, guru. Next ride?', 'Game over, ಗುರು. Next ride?'], ['Khatam maga! Bengaluru roads are mine!', 'ಖತಮ್ ಮಗಾ! Bengaluru roads are mine!']],
    ko_self: [['Ayyo! Ivattu luck chennagilla!', 'ಅಯ್ಯೋ! ಇವತ್ತು luck ಚೆನ್ನಾಗಿಲ್ಲ!'], ['Ok ok, this time nindu. Next time nandu!', 'Ok ok, this time ನಿಂದು. Next time ನಂದು!']],
    respawn: [['Ravi is back, maga! Round two!', 'Ravi is back, ಮಗಾ! Round two!'], ['Full tank, full josh! Baa guru!', 'Full tank, full ಜೋಶ್! ಬಾ ಗುರು!']],
    pickup: [['Box nandu, maga! Now watch!', 'Box ನಂದು, ಮಗಾ! Now watch!']],
    item: [['Thago gift, maga!', 'ತಗೋ gift, ಮಗಾ!'], ['Special delivery from Ravi!', 'Special delivery from Ravi!']],
    slip: [['Ayyo! Yaarappa idanna road mele haakiddu?', 'ಅಯ್ಯೋ! ಯಾರಪ್ಪಾ ಇದನ್ನ road ಮೇಲೆ ಹಾಕಿದ್ದು?']],
    cow: [['Amma, swalpa side kodi!', 'ಅಮ್ಮಾ, ಸ್ವಲ್ಪ side ಕೊಡಿ!']],
    crash: [['Ayyo, stall-ge guddide! Sorry anna!', 'ಅಯ್ಯೋ, stall ಗೆ ಗುದ್ದಿದೆ! Sorry ಅಣ್ಣ!']],
    predict: [['Nee yelli hogthiya antha nange gothu!', 'ನೀ ಎಲ್ಲಿ ಹೋಗ್ತೀಯಾ ಅಂತ ನಂಗೆ ಗೊತ್ತು!']],
    route: [['Same shortcut again, guru? Nange gothu!', 'Same shortcut again, ಗುರು? ನಂಗೆ ಗೊತ್ತು!']],
    caught: [['Sikkhaakonde maga! I was waiting!', 'ಸಿಕ್ಕಾಕೊಂಡೆ ಮಗಾ! I was waiting!']],
    player_won: [['Sakkath aagi aadide, maga. Respect!', 'ಸಕ್ಕತ್ ಆಗಿ ಆಡಿದೆ, ಮಗಾ. Respect!']],
    player_lost: [['Bengaluru roads are mine, boss! Next ride?', 'Bengaluru roads are mine, boss! Next ride?']],
  },
  manju: {
    start: [['Meter haakidini boss, double charge!', 'Meter ಹಾಕಿದೀನಿ boss, double charge!'], ['One and a half, guru. No bargaining!', 'One and a half, ಗುರು. No bargaining!']],
    chase: [['Meter odtha ide, boss! Waiting charge extra!', 'Meter ಓಡ್ತಾ ಇದೆ, boss! Waiting charge extra!'], ['Ninna hinde barthidini, fare kodbeku!', 'ನಿನ್ನ ಹಿಂದೆ ಬರ್ತಿದೀನಿ, fare ಕೊಡ್ಬೇಕು!']],
    escape: [['Ayyo, fare kodade odhogbitta!', 'ಅಯ್ಯೋ, fare ಕೊಡದೆ ಓಡೋಗ್ಬಿಟ್ಟ!'], ['Escape aadru bill baaki ide, boss!', 'Escape ಆದ್ರೂ bill ಬಾಕಿ ಇದೆ, boss!']],
    hit: [['Adu minimum charge, boss!', 'ಅದು minimum charge, boss!'], ['Night charge double, thago!', 'Night charge double, ತಗೋ!']],
    hurt: [['Full damage maadbitte, repair cost yaar kodthare?', 'Full damage ಮಾಡ್ಬಿಟ್ಟೆ, repair cost ಯಾರ್ ಕೊಡ್ತಾರೆ?'], ['Ayyo, petrol duddu waste aaythu!', 'ಅಯ್ಯೋ, petrol ದುಡ್ಡು waste ಆಯ್ತು!']],
    lowhp: [['Repair bill jaasthi aagthide, boss!', 'Repair bill ಜಾಸ್ತಿ ಆಗ್ತಿದೆ, boss!'], ['Garage-ge drop maadla? Meter mele!', 'Garage ಗೆ drop ಮಾಡ್ಲಾ? Meter ಮೇಲೆ!']],
    ko_player: [['Ride mugithu. Cash or UPI, boss?', 'Ride ಮುಗೀತು. Cash or UPI, boss?'], ['Final fare, plus return charge, guru!', 'Final fare, plus return charge, ಗುರು!']],
    ko_self: [['Ayyo, ivattina collection ella hoythu!', 'ಅಯ್ಯೋ, ಇವತ್ತಿನ collection ಎಲ್ಲ ಹೋಯ್ತು!'], ['Insurance illa, guru! Ninge bill kalisthini!', 'Insurance ಇಲ್ಲ, ಗುರು! ನಿಂಗೆ bill ಕಳಿಸ್ತೀನಿ!']],
    respawn: [['Hosa meter, hosa ride. Banni!', 'ಹೊಸ meter, ಹೊಸ ride. ಬನ್ನಿ!'], ['Manju is back on duty, boss!', 'Manju is back on duty, boss!']],
    pickup: [['Free box? Free andre nange beku!', 'Free box? Free ಅಂದ್ರೆ ನಂಗೆ ಬೇಕು!']],
    item: [['Idu extra charge, boss!', 'ಇದು extra charge, boss!'], ['Luggage charge separate, guru!', 'Luggage charge separate, ಗುರು!']],
    slip: [['Ayyo! Tyre hoythu, yaaru kodthare?', 'ಅಯ್ಯೋ! Tyre ಹೋಯ್ತು, ಯಾರು ಕೊಡ್ತಾರೆ?']],
    cow: [['Hasuge meter haakakke aagalla, swalpa side!', 'ಹಸುಗೆ meter ಹಾಕೋಕೆ ಆಗಲ್ಲ, ಸ್ವಲ್ಪ side!']],
    crash: [['Ayyo, ee damage meter alli barolla!', 'ಅಯ್ಯೋ, ಈ damage meter ಅಲ್ಲಿ ಬರಲ್ಲ!']],
    predict: [['Nim route nange gothu, boss. Shortcut fare extra!', 'ನಿಮ್ route ನಂಗೆ ಗೊತ್ತು, boss. Shortcut fare extra!']],
    route: [['Same shortcut aa? Toll kodbeku, guru!', 'Same shortcut ಆ? Toll ಕೊಡ್ಬೇಕು, ಗುರು!']],
    caught: [['Sikkidya! Pending fare collect maadthini!', 'ಸಿಕ್ಕಿದ್ಯಾ! Pending fare collect ಮಾಡ್ತೀನಿ!']],
    player_won: [['Sakkath ride, boss. Ivattu nim fare free!', 'ಸಕ್ಕತ್ ride, boss. ಇವತ್ತು ನಿಮ್ fare free!']],
    player_lost: [['Meter close. Cash or UPI, boss?', 'Meter close. Cash or UPI, boss?']],
  },
  shivu: {
    start: [['Swalpa think maadu, boss.', 'ಸ್ವಲ್ಪ think ಮಾಡು, boss.'], ['Naanu nodthaane idini. Always.', 'ನಾನು ನೋಡ್ತಾನೇ ಇದೀನಿ. Always.']],
    chase: [['Hogu... naanu hinde idini.', 'ಹೋಗು... ನಾನು ಹಿಂದೆ ಇದೀನಿ.'], ['No hurry. Ninna route nange gothu.', 'No hurry. ನಿನ್ನ route ನಂಗೆ ಗೊತ್ತು.']],
    escape: [['Ok. Next junction alli sigthiya.', 'Ok. Next junction ಅಲ್ಲಿ ಸಿಗ್ತೀಯಾ.'], ['Escape... ivaga maathra.', 'Escape... ಈಗ ಮಾತ್ರ.']],
    hit: [['Expected. Swalpa think maadu, boss.', 'Expected. ಸ್ವಲ್ಪ think ಮಾಡು, boss.'], ['Calculated, maga.', 'Calculated, ಮಗಾ.']],
    hurt: [['Hmm. Good move. Nenapittkothini.', 'ಹ್ಮ್. Good move. ನೆನಪಿಟ್ಕೊಳ್ತೀನಿ.'], ['Interesting... I\'ll remember that.', 'Interesting... I\'ll remember that.']],
    lowhp: [['Smoke kaanisthide. Swalpa careful.', 'Smoke ಕಾಣಿಸ್ತಿದೆ. ಸ್ವಲ್ಪ careful.'], ['One more mistake, ashte.', 'One more mistake, ಅಷ್ಟೇ.']],
    ko_player: [['This time, escape illa.', 'This time, escape ಇಲ್ಲ.'], ['I was waiting for you.', 'I was waiting for you.']],
    ko_self: [['Hmm. Ee sala ninge.', 'ಹ್ಮ್. ಈ ಸಲ ನಿಂಗೆ.'], ['Fine. I\'m learning too, maga.', 'Fine. I\'m learning too, ಮಗಾ.']],
    respawn: [['Back. Plan ready ide.', 'Back. Plan ready ಇದೆ.'], ['Hosa plan. Same target.', 'ಹೊಸ plan. Same target.']],
    pickup: [['Idu use aagatte. Later.', 'ಇದು use ಆಗುತ್ತೆ. Later.']],
    item: [['Timing, maga. Everything is timing.', 'Timing, ಮಗಾ. Everything is timing.'], ['Right place, right time.', 'Right place, right time.']],
    slip: [['Hmm. Idanna calculate maadilla.', 'ಹ್ಮ್. ಇದನ್ನ calculate ಮಾಡಿಲ್ಲ.']],
    cow: [['Hasu first. Patience.', 'ಹಸು first. Patience.']],
    crash: [['Small mistake. Saaku.', 'Small mistake. ಸಾಕು.']],
    predict: [['Nange gothittu. You always come this way.', 'ನಂಗೆ ಗೊತ್ತಿತ್ತು. You always come this way.']],
    route: [['Same route again, maga?', 'Same route again, ಮಗಾ?'], ['Same shortcut again, maga? Nange gothittu!', 'Same shortcut again, ಮಗಾ? ನಂಗೆ ಗೊತ್ತಿತ್ತು!']],
    caught: [['Kaaythidde. I was waiting for you.', 'ಕಾಯ್ತಿದ್ದೆ. I was waiting for you.']],
    player_won: [['Good game. Next time, nanna plan bere.', 'Good game. Next time, ನನ್ನ plan ಬೇರೆ.']],
    player_lost: [['Patterns, maga. Always patterns.', 'Patterns, ಮಗಾ. Always patterns.']],
  },
  thimma: {
    start: [['Side kodi, guru! Signal green aaythu!', 'Side ಕೊಡಿ, ಗುರು! Signal green ಆಯ್ತು!'], ['Bengaluru traffic alli daily practice, boss!', 'Bengaluru traffic ಅಲ್ಲಿ daily practice, boss!']],
    chase: [['Indicator haakappa! Yelli hogthiya?', 'Indicator ಹಾಕಪ್ಪಾ! ಎಲ್ಲಿ ಹೋಗ್ತೀಯಾ?'], ['Yenappa, road nim appandaa?', 'ಏನಪ್ಪಾ, road ನಿಮ್ ಅಪ್ಪಂದಾ?']],
    escape: [['Ayyo, gap alli nuggibitta!', 'ಅಯ್ಯೋ, gap ಅಲ್ಲಿ ನುಗ್ಗಿಬಿಟ್ಟ!'], ['Lane discipline illa, escape maathra!', 'Lane discipline ಇಲ್ಲ, escape ಮಾತ್ರ!']],
    hit: [['Side kodu andre kelalla! Thago!', 'Side ಕೊಡು ಅಂದ್ರೆ ಕೇಳಲ್ಲ! ತಗೋ!'], ['Horn kelisalilva? Ishtu loud!', 'Horn ಕೇಳಿಸಲಿಲ್ವಾ? ಇಷ್ಟು loud!']],
    hurt: [['Ayyo, Silk Board traffic is better than your driving!', 'ಅಯ್ಯೋ, Silk Board traffic is better than your driving!'], ['Yenappa! Mirror nodalva?', 'ಏನಪ್ಪಾ! Mirror ನೋಡಲ್ವಾ?']],
    lowhp: [['Ninna auto hoge bidthide! Pollution case!', 'ನಿನ್ನ auto ಹೊಗೆ ಬಿಡ್ತಿದೆ! Pollution case!'], ['Breakdown aagatte, side-ge haaku!', 'Breakdown ಆಗುತ್ತೆ, side ಗೆ ಹಾಕು!']],
    ko_player: [['Road clear aaythu! Thank you, guru!', 'Road clear ಆಯ್ತು! Thank you, ಗುರು!'], ['Wrong side alli bandre heege aagodu!', 'Wrong side ಅಲ್ಲಿ ಬಂದ್ರೆ ಹೀಗೇ ಆಗೋದು!']],
    ko_self: [['Ayyo! Ee traffic alli yaaru drive maadthare?', 'ಅಯ್ಯೋ! ಈ traffic ಅಲ್ಲಿ ಯಾರು drive ಮಾಡ್ತಾರೆ?'], ['Complaint kodthini! Traffic police yelli?', 'Complaint ಕೊಡ್ತೀನಿ! Traffic police ಎಲ್ಲಿ?']],
    respawn: [['Matte traffic! Side kodi, side kodi!', 'ಮತ್ತೆ traffic! Side ಕೊಡಿ, side ಕೊಡಿ!'], ['Thimma is back! Horn ready!', 'Thimma is back! Horn ready!']],
    pickup: [['Box sikthu! Finally ondu good news!', 'Box ಸಿಕ್ತು! Finally ಒಂದು good news!']],
    item: [['Thago, traffic jam special!', 'ತಗೋ, traffic jam special!'], ['Road block! Ivaga nodu!', 'Road block! ಈಗ ನೋಡು!']],
    slip: [['Ayyo! Yaarappa banana peel haakiddu?', 'ಅಯ್ಯೋ! ಯಾರಪ್ಪಾ banana peel ಹಾಕಿದ್ದು?']],
    cow: [['Amma, swalpa side kodi! Office-ge late aagthide!', 'ಅಮ್ಮಾ, ಸ್ವಲ್ಪ side ಕೊಡಿ! Office ಗೆ late ಆಗ್ತಿದೆ!']],
    crash: [['Footpath mele stall! Yenappa ee city!', 'Footpath ಮೇಲೆ stall! ಏನಪ್ಪಾ ಈ city!']],
    predict: [['Ninna U-turn nange gothu, guru!', 'ನಿನ್ನ U-turn ನಂಗೆ ಗೊತ್ತು, ಗುರು!']],
    route: [['Shortcut alli traffic ide, guru! Naane traffic!', 'Shortcut ಅಲ್ಲಿ traffic ಇದೆ, ಗುರು! ನಾನೇ traffic!']],
    caught: [['Sikkidya! Ee gully jam aaythu!', 'ಸಿಕ್ಕಿದ್ಯಾ! ಈ gully jam ಆಯ್ತು!']],
    player_won: [['Ok guru, ninna driving sakkath. Traffic ginta better!', 'Ok ಗುರು, ನಿನ್ನ driving ಸಕ್ಕತ್. Traffic ಗಿಂತ better!']],
    player_lost: [['Traffic gelthu, guru! Always gelthu!', 'Traffic ಗೆಲ್ತು, ಗುರು! Always ಗೆಲ್ತು!']],
  },
  chandra: {
    start: [['First one chai, then full fight!', 'First ಒಂದು chai, then full fight!'], ['Swalpa chill maadu, guru! Fun maadona!', 'ಸ್ವಲ್ಪ chill ಮಾಡು, ಗುರು! Fun ಮಾಡೋಣ!']],
    chase: [['Chai beda? Ok, hit beka!', 'Chai ಬೇಡ? Ok, hit ಬೇಕಾ!'], ['Baa guru, cutting chai speed alli barthini!', 'ಬಾ ಗುರು, cutting chai speed ಅಲ್ಲಿ ಬರ್ತೀನಿ!']],
    escape: [['Hogli bidu, chai break time!', 'ಹೋಗ್ಲಿ ಬಿಡು, chai break time!'], ['Escape aadya? Next time nodona!', 'Escape ಆದ್ಯಾ? Next time ನೋಡೋಣ!']],
    hit: [['Surprise, maga! Hehe!', 'Surprise, ಮಗಾ! ಹೆಹೆ!'], ['Ondu small gift, chai jothe!', 'ಒಂದು small gift, chai ಜೊತೆ!']],
    hurt: [['Ayyo, nanna chai chelli hoythu!', 'ಅಯ್ಯೋ, ನನ್ನ chai ಚೆಲ್ಲಿ ಹೋಯ್ತು!'], ['Haha, sakkath hit! But naanu bidalla!', 'ಹಹ, ಸಕ್ಕತ್ hit! But ನಾನು ಬಿಡಲ್ಲ!']],
    lowhp: [['Ondu chai kudi guru, ninna auto tired aagide!', 'ಒಂದು chai ಕುಡಿ ಗುರು, ನಿನ್ನ auto tired ಆಗಿದೆ!'], ['Swalpa rest maadu maga, hehe!', 'ಸ್ವಲ್ಪ rest ಮಾಡು ಮಗಾ, ಹೆಹೆ!']],
    ko_player: [['Chai break for you, guru! Hehe!', 'Chai break for you, ಗುರು! ಹೆಹೆ!'], ['Sorry maga, chai nanna treat!', 'Sorry ಮಗಾ, chai ನನ್ನ treat!']],
    ko_self: [['Ayyo! Chai break beda antha helde!', 'ಅಯ್ಯೋ! Chai break ಬೇಡ ಅಂತ ಹೇಳ್ದೆ!'], ['Ok ok, one cutting chai and I\'m back!', 'Ok ok, one cutting chai and I\'m back!']],
    respawn: [['One cutting chai and I\'m back!', 'One cutting chai and I\'m back!'], ['Chai mugithu, game shuru!', 'Chai ಮುಗೀತು, game ಶುರು!']],
    pickup: [['Box aa? Chai jothe biscuit!', 'Box ಆ? Chai ಜೊತೆ biscuit!']],
    item: [['Chai power, maga! Full speed!', 'Chai power, ಮಗಾ! Full speed!'], ['Sakkath boost, maga!', 'ಸಕ್ಕತ್ boost, ಮಗಾ!']],
    slip: [['Ayyo, jaari bidde! Hehe, chai ok ide!', 'ಅಯ್ಯೋ, ಜಾರಿ ಬಿದ್ದೆ! ಹೆಹೆ, chai ok ಇದೆ!']],
    cow: [['Namaskara Gowramma! Swalpa side kodi!', 'ನಮಸ್ಕಾರ ಗೌರಮ್ಮ! ಸ್ವಲ್ಪ side ಕೊಡಿ!']],
    crash: [['Oops! Sorry anna, ondu chai kodsthini!', 'Oops! Sorry ಅಣ್ಣ, ಒಂದು chai ಕೊಡಿಸ್ತೀನಿ!']],
    predict: [['Nim route nange gothu guru, chai stall pakkane!', 'ನಿಮ್ route ನಂಗೆ ಗೊತ್ತು ಗುರು, chai stall ಪಕ್ಕಾನೇ!']],
    route: [['Same shortcut aa? Naanu illi chai kudithidde!', 'Same shortcut ಆ? ನಾನು ಇಲ್ಲಿ chai ಕುಡೀತಿದ್ದೆ!']],
    caught: [['Surprise! Chai jothe ambush!', 'Surprise! Chai ಜೊತೆ ambush!']],
    player_won: [['Sakkath aagi aadide, maga! Banni, chai nanna treat!', 'ಸಕ್ಕತ್ ಆಗಿ ಆಡಿದೆ, ಮಗಾ! ಬನ್ನಿ, chai ನನ್ನ treat!']],
    player_lost: [['Game mugithu! Banni, chai kudiyona!', 'Game ಮುಗೀತು! ಬನ್ನಿ, chai ಕುಡಿಯೋಣ!']],
  },
};

// What the rivals have learned about you, said by whichever rival is talking. {dir} and {item} are filled from the
// real learned profile (src/ai/memory.js); the generator records one clip per value.
const FACTS = {
  escape: [['Hit aadmele yavaglu {dir}, maga. Nange gothu!', 'Hit ಆದ್ಮೇಲೆ ಯಾವಾಗ್ಲೂ {dir}, ಮಗಾ. ನಂಗೆ ಗೊತ್ತು!']],
  item: [['{item} again aa? So predictable, guru!', '{item} again ಆ? So predictable, ಗುರು!']],
  shortcut: [['Ninna favourite shortcut nange gothu, maga!', 'ನಿನ್ನ favourite shortcut ನಂಗೆ ಗೊತ್ತು, ಮಗಾ!']],
  rear: [['Hindinda attack aa? Mirror nodthidini!', 'ಹಿಂದಿಂದ attack ಆ? Mirror ನೋಡ್ತಿದೀನಿ!']],
  dung: [['Ninna hinde barolla, gobar trick gothu!', 'ನಿನ್ನ ಹಿಂದೆ ಬರಲ್ಲ, gobar trick ಗೊತ್ತು!']],
  close: [['Yavaglu charge maadthiya, baa nodona!', 'ಯಾವಾಗ್ಲೂ charge ಮಾಡ್ತೀಯಾ, ಬಾ ನೋಡೋಣ!']],
  far: [['Hattira baroke bhaya na, maga?', 'ಹತ್ರ ಬರೋಕೆ ಭಯ ನಾ, ಮಗಾ?']],
};
export const FACT_VALUES = { dir: ['left turn', 'right turn', 'straight'], item: ['Coconut Cannon', 'Cow Dung Bomb', 'Traffic Police Shield', 'Pothole'] };

// Auto-to-auto conversations. Each one is played only when its trigger is really happening in the AI
// (src/audio/talk.js checks the director's roles): roles a, b, c are filled with the drivers doing it.
const CONVOS = {
  boxin: [ // two or more rivals are closing in on the player together (director: box-in)
    [['a', 'Left side block maadu!', 'Left side block ಮಾಡು!'], ['b', 'Aaythu guru, you go right!', 'ಆಯ್ತು ಗುರು, you go right!'], ['a', 'Got him this time!', 'Got him this time!']],
    [['a', 'Surround maadi, ellaru!', 'Surround ಮಾಡಿ, ಎಲ್ಲರೂ!'], ['b', 'Naanu munde idini, nee hinde baa!', 'ನಾನು ಮುಂದೆ ಇದೀನಿ, ನೀ ಹಿಂದೆ ಬಾ!']],
  ],
  ambush: [ // a rival is assigned to wait at the player's favourite shortcut (director: ambush role)
    [['a', 'Avnu same shortcut use maadthane. Naanu alli kaaythini.', 'ಅವ್ನು same shortcut use ಮಾಡ್ತಾನೆ. ನಾನು ಅಲ್ಲಿ ಕಾಯ್ತೀನಿ.'], ['b', 'Sari, naanu hindinda barthini!', 'ಸರಿ, ನಾನು ಹಿಂದಿಂದ ಬರ್ತೀನಿ!']],
  ],
  intercept: [ // one rival cuts off the predicted route while another blocks the escape side (director: intercept + block)
    [['a', 'Naanu munde cut maadthini!', 'ನಾನು ಮುಂದೆ cut ಮಾಡ್ತೀನಿ!'], ['b', 'Naanu escape block maadthini!', 'ನಾನು escape block ಮಾಡ್ತೀನಿ!']],
  ],
  banter: [ // a quiet moment: two rivals near each other, neither chasing the player
    [['thimma', 'Side kodi! Yenappa traffic!', 'Side ಕೊಡಿ! ಏನಪ್ಪಾ traffic!'], ['chandra', 'Swalpa chill maadu, guru. Chai beka?', 'ಸ್ವಲ್ಪ chill ಮಾಡು, ಗುರು. Chai ಬೇಕಾ?'], ['thimma', 'Chai beda, first win maadu!', 'Chai ಬೇಡ, first win ಮಾಡು!']],
    [['ravi', 'Manju, ivattu naane winner!', 'Manju, ಇವತ್ತು ನಾನೇ winner!'], ['manju', 'Modlu hindina fare kodu, aamele nodona!', 'ಮೊದ್ಲು ಹಿಂದಿನ fare ಕೊಡು, ಆಮೇಲೆ ನೋಡೋಣ!']],
    [['ravi', 'Shivu, yaake ishtu quiet?', 'Shivu, ಯಾಕೆ ಇಷ್ಟು quiet?'], ['shivu', 'Plan maadthidini. Nee horn hodi, saaku.', 'Plan ಮಾಡ್ತಿದೀನಿ. ನೀ horn ಹೊಡಿ, ಸಾಕು.']],
  ],
  rival_ko: [ // one rival knocks out another (a = killer, b = victim)
    [['b', 'Ayyo, naanu ninna team!', 'ಅಯ್ಯೋ, ನಾನು ನಿನ್ನ team!'], ['a', 'Team illa, maga. Ivattu ellaru rivals!', 'Team ಇಲ್ಲ, ಮಗಾ. ಇವತ್ತು ಎಲ್ಲರೂ rivals!']],
  ],
};

// RJ Anna on 91.1 Gully FM (the live radio commentary)
const RJ = {
  start: [['Namaskara Bengaluru! Six autos, one ring road, zero rules!', 'ನಮಸ್ಕಾರ Bengaluru! Six autos, one ring road, zero rules!'], ['Welcome to 91.1 Gully FM, the only station louder than Silk Board traffic!', 'Welcome to 91.1 Gully FM, the only station louder than Silk Board traffic!']],
  player_kill: [['Sakkath hit, guru! That auto is going straight to the garage!', 'ಸಕ್ಕತ್ hit, ಗುರು! That auto is going straight to the garage!'], ['Ayyo! Somebody call a mechanic, maga!', 'ಅಯ್ಯೋ! Somebody call a mechanic, ಮಗಾ!'], ['Full meter, full damage!', 'Full meter, full damage!']],
  player_ko: [['Ayyo! Our hero is down! Swalpa adjust maadi and come back!', 'ಅಯ್ಯೋ! Our hero is down! ಸ್ವಲ್ಪ adjust ಮಾಡಿ and come back!'], ['That one hurt, maga. Five seconds of thinking time!', 'That one hurt, ಮಗಾ. Five seconds of thinking time!']],
  rival_ko: [['Rivals fighting rivals! I love this city!', 'Rivals fighting rivals! I love this city!'], ['Khatam! One less auto on the road!', 'ಖತಮ್! One less auto on the road!']],
  ambush: [['They read your route, maga! The AI was waiting for you!', 'They read your route, ಮಗಾ! The AI was waiting for you!'], ['Trap at the shortcut! These AI drivers did their homework!', 'Trap at the shortcut! These AI drivers did their homework!']],
  boxin: [['They\'re boxing you in! Two from the front, one from the side!', 'They\'re boxing you in! Two from the front, one from the side!'], ['Teamwork from the AI autos! Escape, maga, escape!', 'Teamwork from the AI autos! Escape, ಮಗಾ, escape!']],
  item: [['What a power-up! Bengaluru has never seen this!', 'What a power-up! Bengaluru has never seen this!'], ['Chaos delivered, piping hot!', 'Chaos delivered, piping hot!']],
  lead: [['New leader on the board! Everyone, eyes on that auto!', 'New leader on the board! Everyone, eyes on that auto!']],
  min1: [['One minute left! Meter is running, guru!', 'One minute left! Meter is running, ಗುರು!']],
  sec30: [['Thirty seconds! Last chance for glory!', 'Thirty seconds! Last chance for glory!']],
  wish: [['The AI granted a wish! Only in Bengaluru!', 'The AI granted a wish! Only in Bengaluru!']],
  lowhp: [['Ayyo, our hero is smoking! Find a shield, maga!', 'ಅಯ್ಯೋ, our hero is smoking! Find a shield, ಮಗಾ!'], ['Health is in the red! Hide behind a building, guru!', 'Health is in the red! Hide behind a building, ಗುರು!']],
};

const mk = (id, [text, tts]) => ({ id, text, tts });
export const LINES = Object.fromEntries(Object.entries(L).map(([d, evs]) => [d, Object.fromEntries(Object.entries(evs).map(([ev, arr]) => [ev, arr.map((x, i) => mk(`${d}.${ev}.${i}`, x))]))]));
export const FACT_LINES = Object.fromEntries(Object.entries(FACTS).map(([f, arr]) => [f, arr.map((x, i) => mk(`fact.${f}.${i}`, x))]));
export const CONVO_LINES = Object.fromEntries(Object.entries(CONVOS).map(([k, list]) => [k, list.map((c, i) => c.map(([role, text, tts], j) => ({ id: `convo.${k}.${i}.${j}`, role, text, tts })))]));
export const RJ_LINES = Object.fromEntries(Object.entries(RJ).map(([ev, arr]) => [ev, arr.map((x, i) => mk(`rj.${ev}.${i}`, x))]));

// fill {dir} / {item}; the clip id carries the value so each filled line has its own recording
export function fillLine(line, vals = {}){
  let { id, text, tts } = line; const used = [];
  for (const [k, v] of Object.entries(vals)) if (text.includes(`{${k}}`)) { text = text.split(`{${k}}`).join(v); tts = tts.split(`{${k}}`).join(v); used.push(String(v).toLowerCase().replace(/[^a-z]+/g, '-')); }
  return { id: used.length ? `${id}.${used.join('.')}` : id, text, tts };
}

// every line a driver can say, for the clip generator and the tests
export function allLines(){
  const out = [];
  for (const d of DRIVER_IDS) for (const arr of Object.values(LINES[d])) for (const l of arr) out.push({ voice: d, ...l });
  for (const d of DRIVER_IDS) for (const arr of Object.values(FACT_LINES)) for (const l of arr) {
    const keys = Object.keys(FACT_VALUES).filter(k => l.text.includes(`{${k}}`));
    if (!keys.length) out.push({ voice: d, ...l, id: `${d}.${l.id}` });
    else for (const v of FACT_VALUES[keys[0]]) { const f = fillLine(l, { [keys[0]]: v }); out.push({ voice: d, ...f, id: `${d}.${f.id}` }); }
  }
  for (const list of Object.values(CONVO_LINES)) for (const c of list) for (const l of c) {
    const voices = DRIVER_IDS.includes(l.role) ? [l.role] : DRIVER_IDS; // a / b roles can be any driver
    for (const d of voices) out.push({ voice: d, id: `${d}.${l.id}`, text: l.text, tts: l.tts });
  }
  for (const arr of Object.values(RJ_LINES)) for (const l of arr) out.push({ voice: 'rj', ...l });
  return out;
}
// the clip id a driver uses for a fact or conversation line (they're shared lines, recorded once per voice)
export const clipId = (voice, line) => line.id.startsWith(`${voice}.`) || line.id.startsWith('rj.') ? line.id : `${voice}.${line.id}`;
