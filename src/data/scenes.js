// The story scenes, played on the race's own road with its own cars. before[i] opens race i of LEVELS, after[i] follows a win.
// Places are [across the road, along it] in metres; across: + is the right-hand kerb. Everything is measured from the spot `at`.
// cars: name -> [across, along, turn]. 'you', 'cop', 'cop2', or a rival's name; turn in degrees, 0 faces up the road.
// cast: name -> [across, along, who or what they face]. helmet: true for Vesper before the last scene.
// beats: a line   ['marlo', 'words', how]     how: close (default), over (over a shoulder), two (both people)
//        or a shot { t: seconds, cam, look, to: where the camera glides, drive: { car: [[across, along], ...] }, walk: { who: [across, along] }, act: { who: movement }, siren, text }
const wide = (t, more = {}) => ({ t, cam: [-6.5, -9, 1.5], to: [-4.5, -8, 1.7], look: [1, 2, 1.1], ...more });

export const before = [
  { at: 70, cars: { you: [3, -2, 0], Dockside: [-3.4, 5, 180] }, cast: { marlo: [0.9, -0.6, 'you'], you: [0.4, 1.3, 'marlo'], dock: [-3.2, 1.6, 'you'] }, beats: [
    { t: 4.2, cam: [-5.5, 10, 0.7], to: [-4.5, 8, 1], look: [2, -3, 0.8], drive: { you: [[3, -46], [3, -2]] }, hide: ['marlo', 'you'], text: 'Container Row, 18:52' },
    ['marlo', 'Sun’s going down, the port’s closed, and nobody here knows your name. Good. Nobody blocks a nobody.', 'two'],
    ['you', 'That’s the plan? Be nobody?'], ['marlo', 'For about four minutes.', 'over'],
    { t: 1.8, cam: [2.6, 4.6, 1.5], look: [-1.8, 1.5, 1.4], walk: { dock: [-1.1, 2.2] } },
    ['dock', 'That a hatchback? Cute. The snack van’s the other way.'], ['you', 'I’ll bring you something back from the finish.', 'over'],
    ['marlo', 'Top three and they have to let you in the next one. See a ramp, take it. A long jump fills your boost.', 'close'] ] },
  { at: 70, cars: { you: [3, -2, 0], Static: [-3, 0.5, 0] }, cast: { you: [0.9, 1.4, 'static'], static: [-1.1, 2.2, 'you'], marlo: [1.5, -0.5, 'static'] }, beats: [
    { t: 3.8, cam: [5.5, 9, 0.6], to: [4.4, 8, 0.9], look: [-2, 0, 0.8], drive: { Static: [[-3, -44], [-3, 0.5]] }, hide: ['static'], text: 'Glass Mile, 22:30' },
    ['static', 'Heard about the harbour. Boats don’t turn corners, though. My streets are all corners.', 'two'], ['you', 'Then you’ll see me coming in every window.'],
    ['static', 'What do they call you?', 'over'], ['you', 'Ask me at the finish.'],
    ['marlo', 'Static’s quick and knows it. Finish top two and people start repeating your name.'], ['marlo', 'Careful who hears it. There’s a new captain on nights.', 'over'] ] },
  { at: 120, cars: { you: [2.4, -12, 0], cop: [0, 9, 78], cop2: [2, -46, 0] }, cast: { rourke: [-1.6, 6.4, 'you'], you: [0.7, -10.4, 'rourke'] }, beats: [
    { t: 3.6, cam: [-4.5, -20, 0.8], to: [-3, -18, 1.2], look: [1, 6, 1], drive: { you: [[2.4, -70], [2.4, -12]] }, hide: ['you'], siren: 0.5, text: 'Uptown, 23:10. Going home.' },
    { t: 2, cam: [3.4, -5.4, 1.4], to: [2.6, -4.6, 1.5], look: [-1.6, 6.4, 1.5], siren: 0.5 },
    ['rourke', 'This is Captain Rourke, Night Unit. I have your plate, your colour and your exit. Step away from the car.'], ['you', 'You don’t have my name, though.'],
    ['rourke', 'By morning I will. Nobody races in my city twice.', 'close'],
    ['marlo', 'It’s Marlo. Somebody told them where you’d be. Get in and drive. Keep moving and they can’t box you in.', 'phone'],
    { t: 2.6, cam: [5, -4, 0.6], look: [2, -30, 0.8], drive: { cop2: [[2, -95], [2, -24]] }, siren: 1, hide: ['you'] } ] },
  { at: 80, cars: { you: [3, -2, 0], Hush: [-3, 1, 0] }, cast: { sister: [-1.2, 2, 'you'], you: [1, 1.6, 'sister'], marlo: [1.6, 0, 'sister'] }, beats: [
    wide(3.4, { cam: [-8, 12, 2.6], to: [-6, 10, 2.2], look: [0, 0, 1], text: 'Fog Pass, 01:15' }),
    ['you', 'Nice night for it.', 'two'], ['sister', '…'], ['you', 'Right.', 'over'], ['marlo', 'That’s Hush. Doesn’t say much. Up here they only respect a car going sideways.'],
    ['marlo', 'So: top two, and 6,000 drift points. Slide long, slide often. It fills your boost too.', 'over'], ['sister', 'Watch the edge.'] ] },
  { at: 80, cars: { you: [3, -2, 0], Mesa: [-3, 0, 0] }, cast: { dust: [-1.2, 1.6, 'you'], you: [0.9, 1.7, 'dust'], marlo: [1.7, 0.2, 'you'] }, beats: [
    { t: 3.8, cam: [6, 12, 0.5], to: [5, 10, 0.8], look: [-1, -4, 0.9], drive: { Mesa: [[-3, -60], [-3, 0]] }, hide: ['dust'], text: 'Dry Lake, 04:40' },
    ['dust', 'Out here there’s no traffic and no excuses. Just the clock and me.', 'two'], ['you', 'Who’s the clock for?'],
    ['dust', 'Vesper. Six years at the top. Never beaten. Never once pulled over, either. Funny, that.'], ['marlo', 'Win it, and win it before the clock runs out, or Vesper won’t even look at you.', 'over'], ['you', 'Then let’s be early.'] ] },
  { at: 70, cars: { you: [3, -2, 0], Static: [-3.2, -1, 0], Dockside: [-3.2, 6, 0] }, cast: { static: [-1.2, 1, 'you'], you: [0.9, 1.4, 'static'], dock: [-0.6, 3.1, 'you'], marlo: [1.7, -0.3, 'static'] }, beats: [
    wide(3.2, { text: 'Container Row, 19:05. The second night.' }),
    ['static', 'Rourke’s people took Neon Jo’s car last night. It was parked. How do they know where we park?', 'two'], ['you', 'Somebody’s talking.'], ['static', 'It’s not me. I like being talked about, not talking.', 'over'],
    ['marlo', 'Race anyway. If we hide, whoever is talking wins.'], ['dock', 'They’ll come in on the first lap. Let them bump someone else.'] ] },
  { at: 90, cars: { you: [2.6, -14, 0], cop: [-2.4, 7, 60], cop2: [2.6, 9, -60] }, cast: { rourke: [0, 5, 'you'], you: [0.9, -10.6, 'rourke'] }, beats: [
    { t: 3.4, cam: [-5, -22, 2.4], to: [-3, -19, 1.8], look: [0, 6, 1], siren: 0.6, text: 'Fog Pass, 02:20' },
    ['rourke', 'There is one road off this mountain and I am parked on it.'], ['you', 'Who told you I’d be up here?'], ['rourke', 'Someone who wants you gone more than I do.', 'close'],
    ['marlo', 'Sold again. They’re not here to write tickets. Put one of them on its roof and the rest will hang back.', 'phone'], ['marlo', 'One hit won’t do it. Hit it again before it settles.', 'phone'],
    { t: 2.2, cam: [-1.4, -8.6, 0.9], to: [-0.8, -9, 1], look: [2.6, -13, 0.9], hide: ['you'], siren: 0.8 } ] },
  { at: 80, cars: { you: [3, -2, 0], Mesa: [-3, 0, 0] }, cast: { dust: [-1.1, 1.7, 'you'], you: [0.9, 1.6, 'dust'], marlo: [1.8, 0, 'dust'] }, beats: [
    wide(3, { text: 'Dry Lake, 04:05' }),
    ['dust', 'Someone hands us over one at a time. Soon there’s nobody left to race. That’s one way to stay on top.', 'two'], ['you', 'You mean Vesper.'],
    ['dust', 'I mean I’m still going to try to beat you. I just want you to know why I’m angry.', 'close'], ['marlo', 'Police will join late. Be in front by then.', 'over'] ] },
  { at: 80, cars: { you: [3, -2, 0], Hush: [-3, 1, 0], Dockside: [-3, -6, 0] }, cast: { dock: [-1.4, 0.4, 'you'], you: [1, 1.5, 'dock'], sister: [-0.9, 2.9, 'you'], marlo: [1.8, 0, 'dock'] }, beats: [
    wide(3.2, { text: 'Sunrise Causeway, 05:55' }),
    ['dock', 'I’ve got a friend in the police yard. She says the tips all come from one phone. Always just before a race.', 'two'], ['you', 'Whose phone?'],
    ['sister', 'I know where the calls are made. Beat me to the lighthouse and I’ll show you.'], ['marlo', 'That’s more words than I’ve heard from Hush in a year. Win this one.'] ] },
  { at: 70, cars: { you: [3, -2, 0], Sable: [-3, 6, 180], Ash: [-3.2, -4, 0] }, cast: { dock: [-0.9, 1.2, 'you'], you: [1, 1.5, 'dock'], marlo: [1.7, -0.2, 'dock'] }, beats: [
    wide(3.2, { cam: [5.5, 13, 0.8], to: [4.5, 11, 1.1], text: 'Container Row, 19:20. The last night.' }),
    ['dock', 'Vesper’s crew has the harbour tonight. My harbour. They brought folding chairs.', 'two'], ['you', 'Folding chairs.'], ['dock', 'With cup holders.', 'close'],
    ['marlo', 'Win, and do it sideways. 4,000 drift points. I want them to remember it.'], ['dock', 'And leave the chairs. I’m keeping the chairs.', 'over'] ] },
  { at: 100, cars: { you: [2.6, -3, 0], cop: [-2.6, 40, 180], cop2: [2.6, 44, 180] }, cast: { static: [-0.9, 0.6, 'you'], you: [1, 1.1, 'static'], marlo: [1.4, -0.9, 'static'] }, beats: [
    { t: 3.2, cam: [-5, -10, 1.1], to: [-4, -9, 1.3], look: [1, 6, 1.1], siren: 0.3, text: 'Glass Mile, 23:15' },
    ['static', 'We’ve got recordings of Vesper’s calls. Someone has to keep the police busy while I walk them in the front door.', 'two'], ['you', 'How busy?'],
    ['marlo', 'Roll two of them, stay loose, and don’t get boxed in.'], ['static', 'If this goes wrong, tell people I looked good.'],
    { t: 2.8, cam: [4.4, 6, 0.6], look: [0, 40, 0.8], drive: { cop: [[-2.6, 90], [-2.6, 22]], cop2: [[2.6, 96], [2.6, 30]] }, siren: 1 },
    ['rourke', 'No speeches tonight. Every car I have is on Glass Mile.', 'phone'] ] },
  { at: 80, cars: { you: [3, -2, 0], Vesper: [-3, 2, 0], Mesa: [3, -9, 0], Hush: [-3, -7, 0] }, helmet: true, cast: { vesper: [-1, 3, 'you'], you: [0.9, 2.2, 'vesper'], marlo: [1.7, 0, 'you'] }, beats: [
    { t: 4.4, cam: [5.5, 13, 0.5], to: [3.6, 10, 0.9], look: [-2, 0, 0.9], drive: { Vesper: [[-3, -60], [-3, 2]] }, hide: ['vesper'], text: 'Sunrise Causeway, 06:08' },
    ['vesper', 'Three nights, from the harbour to here. It took me two years. I was watching the whole time.', 'two'], ['you', 'And phoning.'],
    ['vesper', 'Yes, I made the calls. You’d be surprised what you’ll do to keep a road. Three laps. Then we’ll both know.'], ['you', 'Know what?', 'over'], ['vesper', 'Which one of us they remember.'],
    ['marlo', 'Rourke gave us two laps of peace, not three. Whatever happens, they know your name now. Go and make Vesper say it.'] ] },
];

export const after = [
  { at: 70, cars: { you: [2.8, 0, 0], Dockside: [-3.2, -1, 0] }, cast: { dock: [-1.1, 2.4, 'you'], you: [0.9, 2.2, 'dock'], marlo: [1.8, 0.8, 'you'] }, beats: [
    ['dock', 'All right. Who’s the hatchback?', 'two'], ['you', 'Nobody.'], ['dock', 'Well, nobody just took my money.', 'over'], ['marlo', 'And that’s how it starts.'] ] },
  { at: 70, cars: { you: [2.8, 0, 0], Static: [-3, 0, 0] }, cast: { static: [-1.1, 2.6, 'you'], you: [0.9, 2.3, 'static'] }, beats: [
    ['you', 'All corners, you said.', 'two'], ['static', 'Fine. I’ll tell them you’re real.'], { t: 2.4, cam: [4.5, 9, 0.9], to: [4, 8.5, 1], look: [-1, 1, 1], siren: 0.2 }, ['static', 'Hear that? Go home the back way.', 'close'] ] },
  { at: 150, cars: { you: [2.8, 0, 0], cop: [0, -40, 30] }, cast: { you: [0.9, 1.8, 'marlo'], marlo: [-0.8, 2.6, 'you'] }, beats: [
    { t: 3, cam: [-3, -48, 1], to: [-2, -47, 1.2], look: [0, -10, 0.8], drive: { you: [[2.8, -60], [2.8, 0]] }, siren: 0.3, hide: ['you', 'marlo'] },
    ['rourke', 'Fast. Good. I was getting bored.', 'phone'], ['marlo', 'They were waiting for you. Not for a racer. For you.', 'two'], ['you', 'Only the people at that race knew my way home.'] ] },
  { at: 80, cars: { you: [2.8, 0, 0], Hush: [-3, 0, 0] }, cast: { sister: [-1, 2.4, 'you'], you: [0.9, 2.2, 'sister'] }, beats: [
    ['sister', 'Good lines.', 'two'], ['you', 'That’s two whole words.'], ['sister', 'Someone called the police on you tonight. Someone who races.', 'close'], { t: 2.4, cam: [5, 8, 1.6], to: [5.5, 9, 1.9], look: [-1, 0, 1], walk: { sister: [-2.6, -1.4] } } ] },
  { at: 80, cars: { you: [2.8, 0, 0], Mesa: [-3, 0, 0] }, cast: { dust: [-1, 2.4, 'you'], you: [0.9, 2.3, 'dust'] }, beats: [
    ['dust', 'Nobody beats that clock. I set that clock.', 'two'], ['you', 'Set it again. I’ll come back.'], ['dust', 'Go home and sleep, rookie. Tomorrow everyone will be looking for you.', 'close'] ] },
  { at: 70, cars: { you: [2.8, 0, 0], Dockside: [-3.2, 0, 0] }, cast: { dock: [-1, 2.4, 'you'], you: [0.9, 2.2, 'dock'], static: [-2, 3.4, 'you'] }, beats: [
    ['dock', 'You raced us and them at the same time. Remind me not to owe you money.', 'two'], ['you', 'You already owe me money.'], ['static', 'They knew the hour. They knew the gate. That wasn’t luck.', 'close'] ] },
  { at: 90, cars: { you: [2.8, -8, 0], cop: [-1.6, 8, 70] }, cast: { rourke: [-0.8, 4.4, 'you'], you: [0.9, -4.8, 'rourke'] }, beats: [
    { t: 2.4, cam: [4.4, 9, 1], to: [3.8, 8.6, 1.1], look: [0, -3, 1], siren: 0.4 }, ['rourke', 'You stopped to see if my driver climbed out. Noted.'], ['you', 'Did they?'], ['rourke', 'Bruised, and very annoyed. Go. Before I remember why I came.', 'close'] ] },
  { at: 80, cars: { you: [2.8, 0, 0], Mesa: [-3, 0, 0] }, cast: { dust: [-1, 2.4, 'you'], you: [0.9, 2.3, 'dust'] }, beats: [
    ['dust', 'Right. I’m with you now. So is Dockside, and Dockside hates everyone.', 'two'], ['you', 'What about Hush?'], ['dust', 'Hush was with you from the first corner. Hush just didn’t say.', 'close'] ] },
  { at: 80, cars: { you: [2.8, 0, 0], Hush: [-3, 0, 0] }, cast: { sister: [-1, 2.4, 'you'], you: [0.9, 2.2, 'sister'] }, beats: [
    { t: 3, cam: [-5, -8, 1.2], to: [-4.5, -7, 1.6], look: [1, 6, 1.4] }, ['sister', 'Here. This is Vesper’s road. The calls come from the phone box, past the lighthouse.', 'two'], ['you', 'Who still uses a phone box?'], ['sister', 'Someone who doesn’t want to be asked.', 'close'] ] },
  { at: 70, cars: { you: [2.8, 0, 0], Sable: [-3, 1, 0] }, cast: { dock: [-0.9, 2.3, 'you'], you: [0.9, 2.3, 'dock'], marlo: [1.9, 1, 'dock'] }, beats: [
    ['dock', 'Good chairs, these.', 'two'], ['you', 'You actually kept them.'], ['marlo', 'That was Vesper’s best crew. Now there’s only the police, and Vesper.', 'close'] ] },
  { at: 100, cars: { you: [2.8, -6, 0], cop: [-2.4, 7, 60], cop2: [2.8, 10, -50] }, cast: { rourke: [-0.8, 3.6, 'you'], you: [0.9, -2.4, 'rourke'], static: [1.6, 4.6, 'you'] }, beats: [
    { t: 2.6, cam: [-5, -9, 1.5], to: [-4, -8, 1.6], look: [0, 4, 1.2], siren: 0.2 }, ['rourke', 'I’ve just listened to a very interesting tape. Six years I’ve been somebody’s broom.'], ['you', 'So what happens now?'],
    ['rourke', 'One race. The causeway, at dawn. I’ll look the other way. For a while.', 'close'], ['static', 'Told you I’d look good.'] ] },
  { at: 80, cars: { you: [2.8, 0, 0], Vesper: [-3, 0, 0], cop: [-2.8, 22, 200] }, helmet: true, cast: { vesper: [-1, 2.6, 'you'], you: [0.9, 2.4, 'vesper'], marlo: [2, 1, 'vesper'], rourke: [-2, 17, 'you'] }, beats: [
    { t: 3.6, cam: [-5, 11, 0.8], to: [-4, 9.5, 1.2], look: [0.5, 0, 1.1], text: 'Sunrise Causeway, 06:21' }, ['vesper', 'Nobody’s ever been in front of me. I didn’t know what the back of a car looked like.', 'two'], ['you', 'Take the helmet off, Vesper.'],
    { t: 1.6, cam: [2.4, 5, 1.6], look: [0.9, 2.4, 1.6], bare: true }, ['vesperFace', 'Six years in that helmet. …It’s a nice morning. I’d forgotten.', 'close'], ['vesperFace', 'So. What do I call the one who beat me?', 'over'], ['you', 'You know my name. Everyone does.'],
    ['rourke', 'I see two people admiring a sunrise. I’ll need one of them to come and talk about some phone calls.'], ['vesperFace', 'I’ll drive myself, Captain. Slowly.', 'close'], ['marlo', 'Listen to that. They’re all saying it. Come on, breakfast’s on you.'],
    { t: 5, cam: [0, -7, 1.4], to: [0, -15, 4.5], look: [0, 12, 1.4], act: { you: 'wave', marlo: 'cheer' } } ] },
];

// Played when the police stop you in a story race
export const caught = { at: null, cars: { you: [2, 0, 0], cop: [-1.2, 8, 75], cop2: [2.4, -8, 0] }, cast: { rourke: [-0.4, 4.6, 'you'], you: [0.4, 2.6, 'rourke'] }, beats: [
  { t: 2.2, cam: [-5, -5, 1.4], to: [-4.4, -4, 1.5], look: [0.6, 4, 1.1], siren: 0.6 }, ['rourke', 'Out of road, rookie. I’m keeping the car until you’ve learned something.', 'two'], ['you', 'I’m a quick learner.'] ] };
