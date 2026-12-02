import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLocalDate, toISODate, dayDiff, dueStatus, formatCountdown, monthGrid, dueDateTime } from '../js/dates.js';
import { parseText, extractDate, extractTime, matchClass } from '../js/parser.js';
import { validateUsername, validateDisplayName, containsProfanity } from '../js/filter.js';
import { parseICS } from '../js/ics.js';
import { keyPoints, answer } from '../js/summarize.js';

const classes = ['English', 'Math', 'Science', 'Social Studies', 'Sex Ed', 'Gym'].map((n, i) => ({ id: 'c' + i, name: n }));
const NOW = new Date(2026, 11, 1, 9, 0); // Tue Dec 1 2026, 9:00 local

test('local date parsing has no off-by-one', () => {
  const d = parseLocalDate('2026-12-05');
  assert.equal(d.getDate(), 5); assert.equal(d.getMonth(), 11); assert.equal(toISODate(d), '2026-12-05');
  assert.equal(parseLocalDate('2026-02-30'), null);
  assert.equal(parseLocalDate('nope'), null);
  assert.equal(dayDiff('2026-03-07', '2026-03-09'), 2); // across US DST change
  assert.equal(monthGrid(2026, 11)[0], '2026-11-29');
  assert.equal(dueDateTime('2026-12-05', '15:30').getHours(), 15);
});

test('due status tags and countdown', () => {
  assert.equal(dueStatus('2026-11-30', '', NOW).label, 'Overdue');
  assert.equal(dueStatus('2026-12-01', '08:00', NOW).label, 'Overdue');
  assert.equal(dueStatus('2026-12-01', '', NOW).label, 'Due today');
  assert.equal(dueStatus('2026-12-02', '', NOW).label, '1 day left');
  assert.equal(dueStatus('2026-12-06', '', NOW).label, '5 days left');
  assert.equal(formatCountdown(90061000), '1d 01:01:01');
});

test('relative date extraction', () => {
  assert.equal(extractDate('due Friday', NOW).date, '2026-12-04');
  assert.equal(extractDate('quiz tomorrow', NOW).date, '2026-12-02');
  assert.equal(extractDate('next Tue', NOW).date, '2026-12-08');
  assert.equal(extractDate('on 12/5', NOW).date, '2026-12-05');
  assert.equal(extractDate('Dec 5th', NOW).date, '2026-12-05');
  assert.equal(extractDate('January 10', NOW).date, '2027-01-10');
  assert.equal(extractDate('in 3 days', NOW).date, '2026-12-04');
  assert.equal(extractDate('2026-12-24', NOW).date, '2026-12-24');
  assert.equal(extractTime('at 3pm').time, '15:00');
  assert.equal(extractTime('by 11:59 PM').time, '23:59');
  assert.equal(extractTime('at 3:30').time, '15:30');
  assert.equal(extractTime('noon').time, '12:00');
});

test('paste parser builds typed items', () => {
  const text = `Hey! Math worksheet 3 is due Friday at 3pm.
Science quiz next Tue in room 204 covers chapters 4-5
English: final exam Dec 15
Tutoring with Ms. Lee tomorrow at 4pm
Soccer practice Thursday 5:30pm
New class: Robotics
Routine: read 20 minutes every night
Remember to bring calculator`;
  const items = parseText(text, { classes, now: NOW });
  const by = (k) => items.filter((i) => i.kind === k);
  const a = by('assignment')[0];
  assert.equal(a.date, '2026-12-04'); assert.equal(a.time, '15:00'); assert.equal(a.classId, 'c1');
  assert.match(a.title, /worksheet 3/i);
  const t = by('test')[0];
  assert.equal(t.subtype, 'quiz'); assert.equal(t.date, '2026-12-08'); assert.equal(t.classId, 'c2'); assert.match(t.location, /room 204/i);
  const e = by('exam')[0];
  assert.equal(e.date, '2026-12-15'); assert.equal(e.classId, 'c0');
  const plans = by('plan');
  assert.equal(plans.length, 2);
  assert.equal(plans[0].tag, 'tutoring'); assert.equal(plans[0].time, '16:00');
  assert.equal(plans[1].tag, 'personal'); assert.equal(plans[1].time, '17:30');
  assert.equal(by('class')[0].title, 'Robotics');
  assert.equal(by('routine').length, 1);
  assert.equal(by('note').length, 1);
});

test('class header context and aliases', () => {
  const items = parseText('## Science\n- Lab report due 12/10\n- Read ch. 6', { classes, now: NOW });
  assert.equal(items.length, 2);
  assert.ok(items.every((i) => i.classId === 'c2'));
  assert.equal(matchClass('AP Bio test', classes).name, 'Science');
  assert.equal(matchClass('PE uniform', classes).name, 'Gym');
});

test('username filter', () => {
  assert.ok(validateUsername('study_buddy').ok);
  assert.ok(validateUsername('classact').ok); // no Scunthorpe false positive
  assert.ok(validateUsername('peacock22').ok);
  assert.equal(validateUsername('ab').ok, false);
  assert.equal(validateUsername('f.u.c.k').ok, false);
  assert.equal(validateUsername('sh1tty').ok, false);
  assert.equal(validateUsername('b1tch_99').ok, false);
  assert.equal(validateUsername('Real_Admin').ok, false);
  assert.equal(validateUsername('dubu_support').ok, false);
  assert.equal(validateUsername('0wner').ok, false);
  assert.equal(validateUsername('Joe', { taken: ['joe'] }).ok, false); // case-insensitive uniqueness
  assert.equal(validateUsername('bad name').ok, false);
  assert.equal(validateDisplayName('Official Moderator').ok, false);
  assert.ok(validateDisplayName('Joe W.').ok);
  assert.ok(!containsProfanity('Grape analysis in Scunthorpe class'.replace('Scunthorpe', 'Leeds')));
});

test('ics parsing (UTC -> local, all-day)', () => {
  const ics = 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:1\r\nSUMMARY:Assignment: Math Worksheet\r\n 3\r\nDTSTART;VALUE=DATE:20261205\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nSUMMARY:Science Quiz\r\nDTSTART:20261208T150000Z\r\nEND:VEVENT\r\nEND:VCALENDAR';
  const ev = parseICS(ics);
  assert.equal(ev.length, 2);
  assert.equal(ev[0].summary, 'Assignment: Math Worksheet3');
  assert.equal(ev[0].date, '2026-12-05'); assert.equal(ev[0].allDay, true);
  const local = new Date(Date.UTC(2026, 11, 8, 15, 0));
  assert.equal(ev[1].date, toISODate(local));
});

test('summaries and Q&A', () => {
  const t = 'Photosynthesis converts light into chemical energy. The test is on Friday. Chlorophyll absorbs light. Plants release oxygen. Remember the light reactions happen in the thylakoid. Lunch was good.';
  assert.ok(keyPoints(t, 3).length === 3);
  const a = answer('When is the test?', [{ id: 'n1', title: 'Bio', text: t }]);
  assert.match(a.answer, /Friday/);
});
