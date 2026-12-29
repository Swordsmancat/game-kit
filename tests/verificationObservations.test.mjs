import { expect, it } from 'vitest';
import { trackObservations } from '../scripts/content-verification/observations.mjs';
import { Unverified } from '../scripts/content-verification/runtime.mjs';

const first = {route:'purchase', stage:'offer'};
const final = {route:'purchase', stage:'receipt'};
function record() {
  const group = {}, samples = [], progress = [];
  const tracker = trackObservations('shop',group,[first,final],samples,point => progress.push(structuredClone(point)));
  return { group, tracker, progress };
}

it('does not count the same step from another route or a repeated opening as a receipt', () => {
  const { tracker, group, progress } = record();
  tracker.observe('price',12,12,first);
  tracker.observe('price',12,12,first);
  tracker.observe('price',12,12,{route:'refund', stage:'receipt'});
  expect(() => tracker.complete()).toThrow(Unverified);
  expect(group.checkpoints.map(p => p.status)).toEqual(['passed','unverified']);
  expect(progress.at(-1).lastPassed).toEqual(first);
  tracker.observe('paid',12,12,final);
  tracker.complete();
  expect(group.checkpoints[1]).toMatchObject({...final,status:'passed'});
});

it('separates a wrong settlement from missing evidence and retains the preceding stage', () => {
  const { tracker, group, progress } = record();
  tracker.observe('offer',12,12,first);
  expect(() => tracker.observe('paid',13,12,final)).toThrow(/paid/);
  expect(group.checkpoints[1].status).toBe('failed');
  expect(progress.at(-1).diagnosis).toMatchObject({kind:'observation', label:'paid', lastPassed:first});
});

it.each(['x','tick','target'])('finds the first changed %s across batches without confusing a second route', field => {
  const { tracker, group } = record();
  const a = {x:1, tick:2, target:null}, b = {x:4, tick:3, target:27};
  tracker.compareInputs(first,[a,b],[a,b]);
  tracker.compareInputs({route:'other',stage:'intro'},[b],[b]);
  const wrong = {...a,[field]:17};
  expect(() => tracker.compareInputs(final,[a,b],[wrong,b])).toThrow(/第 3/);
  expect(group.diagnosis).toMatchObject({stage:'receipt', lastMatch:{position:2,value:b},
    firstDifference:{position:3,expected:a,actual:wrong}});
});

it('distinguishes a missing final press from a press on empty ground', () => {
  const {tracker,group} = record();
  expect(() => tracker.compareInputs(first,[{target:4},{target:null}],[{target:4}])).toThrow(/第 2/);
  expect(group.diagnosis.firstDifference).toEqual({position:2,expected:{target:null},actual:null});
});
