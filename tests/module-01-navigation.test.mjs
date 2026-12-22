import test from 'node:test';
import assert from 'node:assert/strict';
import {createNavigationController,DEFAULT_ROUTES} from '../src/core/navigation.js';

function makeClassList(initial=[]) {
  const values=new Set(initial);
  return {
    toggle(name,force){if(force)values.add(name);else values.delete(name);return values.has(name)},
    contains(name){return values.has(name)}
  };
}

function makeElement(dataset={}) {
  const attributes=new Map();
  return {
    dataset,
    classList:makeClassList(['hidden']),
    setAttribute(name,value){attributes.set(name,value)},
    getAttribute(name){return attributes.get(name)??null}
  };
}

function makeDocument() {
  const views=Object.fromEntries(DEFAULT_ROUTES.map(route=>[route,makeElement()]));
  const buttons=DEFAULT_ROUTES.map(route=>makeElement({nav:route}));
  const listeners=new Map();
  return {
    views,
    buttons,
    getElementById(id){return views[id.replace(/View$/,'')]??null},
    querySelectorAll(selector){return selector==='[data-nav]'?buttons:[]},
    addEventListener(type,handler){listeners.set(type,handler)},
    removeEventListener(type,handler){if(listeners.get(type)===handler)listeners.delete(type)},
    click(route){
      const button=buttons.find(item=>item.dataset.nav===route);
      let prevented=false;
      listeners.get('click')?.({
        target:{closest:selector=>selector==='[data-nav]'?button:null},
        preventDefault(){prevented=true}
      });
      return prevented;
    },
    hasListener(type){return listeners.has(type)}
  };
}

test('primary navigation exposes exactly the four approved destinations',()=>{
  assert.deepEqual(DEFAULT_ROUTES,['home','library','ai','account']);
});

test('navigate updates primary views and accessible current-page state',()=>{
  const doc=makeDocument();
  const transitions=[];
  const navigation=createNavigationController({
    documentRef:doc,
    onBeforeNavigate:change=>transitions.push(['before',change.from,change.to]),
    onAfterNavigate:change=>transitions.push(['after',change.from,change.to])
  });

  assert.equal(navigation.navigate('home'),true);
  assert.equal(doc.views.home.classList.contains('hidden'),false);
  assert.equal(doc.buttons[0].classList.contains('active'),true);
  assert.equal(doc.buttons[0].getAttribute('aria-current'),'page');

  assert.equal(navigation.navigate('library'),true);
  assert.equal(navigation.getCurrentRoute(),'library');
  assert.equal(doc.views.home.classList.contains('hidden'),true);
  assert.equal(doc.views.library.classList.contains('hidden'),false);
  assert.equal(doc.buttons[0].getAttribute('aria-current'),'false');
  assert.equal(doc.buttons[1].getAttribute('aria-current'),'page');
  assert.deepEqual(transitions,[
    ['before',null,'home'],['after',null,'home'],
    ['before','home','library'],['after','home','library']
  ]);
});

test('unknown destinations are rejected without changing current screen',()=>{
  const doc=makeDocument();
  const navigation=createNavigationController({documentRef:doc});
  navigation.navigate('home');
  assert.equal(navigation.navigate('settings'),false);
  assert.equal(navigation.getCurrentRoute(),'home');
  assert.equal(doc.views.home.classList.contains('hidden'),false);
});

test('a cancelled transition leaves route and view state untouched',()=>{
  const doc=makeDocument();
  const navigation=createNavigationController({
    documentRef:doc,
    onBeforeNavigate:({to})=>to!=='account'
  });
  navigation.navigate('home');
  assert.equal(navigation.navigate('account'),false);
  assert.equal(navigation.getCurrentRoute(),'home');
  assert.equal(doc.views.home.classList.contains('hidden'),false);
  assert.equal(doc.views.account.classList.contains('hidden'),true);
});

test('same-destination navigation still runs cleanup hooks for secondary screens',()=>{
  const doc=makeDocument();
  let cleanupCount=0;
  const navigation=createNavigationController({
    documentRef:doc,
    onBeforeNavigate:()=>{cleanupCount++}
  });
  navigation.navigate('library');
  navigation.navigate('library');
  assert.equal(cleanupCount,2);
});

test('delegated navigation handles nav clicks and can be destroyed',()=>{
  const doc=makeDocument();
  const navigation=createNavigationController({documentRef:doc});
  assert.equal(doc.hasListener('click'),true);
  assert.equal(doc.click('ai'),true);
  assert.equal(navigation.getCurrentRoute(),'ai');
  assert.equal(doc.views.ai.classList.contains('hidden'),false);
  navigation.destroy();
  assert.equal(doc.hasListener('click'),false);
});
