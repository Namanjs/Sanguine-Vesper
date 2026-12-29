import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Hunt, blank } from '../../src/game/hunt.js'
import { Stage } from '../../src/render/stage.js'
import { createEvents } from '../../engine/core/events.js'

test('incoming hitstop follows force, with fast recovery between flurry strikes', () => {
  for (const [damage,ifr,stop] of [[12,32,3],[18,32,5],[26,32,6],[34,32,8],[32,8,3]]) {
    const events = []
    const game = new Hunt(blank(), event => events.push(event))
    game.hurt(damage, -1, false, ifr)
    const wound = events.find(e => e.type === 'wound')
    assert.equal(game.freeze, stop)
    assert.equal(wound.n, stop)
    assert.equal(wound.d, -1)
  }
})

test('an execution cue requires a grounded, actionable Hunter in reach', () => {
  const game = new Hunt(blank())
  const {h, enemies:[foe]} = game
  Object.assign(foe, {x:h.x+24, y:h.y, offset:0, act:'kneel'})
  assert.equal(game.executionReady(), foe)
  h.act='hurt'
  assert.ok(!game.executionReady())
  h.act='idle'
  h.d=-1
  assert.ok(!game.executionReady())
  h.d=1
  foe.x+=90
  assert.ok(!game.executionReady())
})

test('a hit kicks in the impact direction, decays and respects reduced motion', () => {
  const stage = new Stage({events:createEvents()}, {}, false, new Uint8Array(1))
  const game = new Hunt(blank())
  const cam = {x:0,y:0}
  const hit = {type:'blood',x:128,y:200,d:-1,n:8}
  stage.react(hit)
  stage.react({...hit,d:1,n:3})
  stage.tick(game,cam,{})
  assert.ok(cam.shakeX<0)
  for(let i=0;i<50;i++) stage.tick(game,cam,{})
  assert.ok(cam.shakeX===0 && cam.shakeY===0)
  assert.equal(stage.particles.length,0)
  stage.react(hit)
  stage.tick(game,cam,{reduced:true})
  assert.ok(cam.shakeX===0 && cam.shakeY===0)
  stage.dispose()
})
