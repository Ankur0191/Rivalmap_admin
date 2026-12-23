import test from "node:test";
import assert from "node:assert/strict";
import {duration,summarize,funnel} from "../src/lib/data/engagement.ts";
const steps=["Briefing","Competitors","Competitors detail"];
const visit=(n,member,session,screen)=>({member_id:member,session_id:session,screen,active_ms:15000,actions:{Scroll:2,Navigation:1},started_at:new Date(n*1000).toISOString(),last_at:new Date(n*1000+15000).toISOString()});
const rows=[visit(0,"a","1",steps[0]),visit(30,"a","1",steps[1]),visit(50,"b","1",steps[2]),visit(70,"a","2",steps[2]),visit(90,"a","1",steps[0])];
test("screens, counts, empty states and minute conversion",()=>{
  const result=summarize(rows);
  assert.equal(result.ms,75000);
  assert.equal(duration(result.ms),"1m 15s");
  assert.equal(result.interactions,15);
  assert.equal(result.screens.find(([s])=>s==="Briefing")[1],30000);
  assert.deepEqual(result.actions,[["Scroll",10],["Navigation",5]]);
  assert.equal(summarize([]).visits,0);
});
test("ordered funnel never joins members, repeated steps or separate sessions",()=>{
  assert.deepEqual(funnel([...rows].reverse(),steps),[1,1,0]);
  assert.deepEqual(funnel([...rows,visit(100,"a","1",steps[2])],steps),[1,1,1]);
});
test("overview deep links count as competitor profile visits",()=>{
  assert.deepEqual(funnel([...rows,visit(110,"a","1","Competitor · overview")],steps),[1,1,1]);
});
