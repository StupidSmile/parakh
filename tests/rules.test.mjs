import {test,before,beforeEach,after} from 'node:test';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment as init,assertSucceeds as yes,assertFails as no} from '@firebase/rules-unit-testing';
import {doc,setDoc,getDoc,updateDoc,deleteDoc,writeBatch,serverTimestamp as now,collection,query,where,getDocs,addDoc} from 'firebase/firestore';
let env;const as=u=>env.authenticatedContext(u).firestore(),seed=f=>env.withSecurityRulesDisabled(c=>f(c.firestore()));
const user=(role,x={})=>({role,name:role,headline:'h',city:'Indore',skills:['Product'],needs:'Engineering',hours:'Full time',remote:true,sectors:[],about:'',link:'',listed:true,at:now(),...x});
const idea=(owner,x={})=>({owner,name:'Tiffin',line:'l',type:'Service',sector:'Food',city:'Indore',problem:'p',customer:'c',model:'m',built:'',talked:1,signups:0,paying:0,v:1,status:'draft',created:now(),sent:null,...x});
const review=(expert,n=4,x={})=>({owner:'f',expert,expertName:'expert',ideaName:'Tiffin',v:1,scores:{problem:n,customer:n,evidence:n,build:n,money:n},score:n*20,good:'g',fix:'f',next:'n',at:now(),...x});
const cred=(v=1)=>({field:'Food',years:5,degrees:[{title:'BTech',place:'X',year:'2010'}],links:[],testimonials:[],v,at:now()});
const listing=(score=80,x={})=>({owner:'f',name:'Tiffin',line:'l',type:'Service',sector:'Food',city:'Indore',score,needs:'Engineering',at:now(),...x});
const match=(by,x={})=>({idea:'i',ideaName:'Tiffin',owner:'f',person:'p',members:['f','p'],names:['founder','individual'],by,hello:'hi',status:'asked',tasks:Array(6).fill(false),started:null,at:now(),...x});
const doReview=(d,n=4,x)=>{const b=writeBatch(d);b.set(doc(d,'reviews/i'),review('e',n,x));b.update(doc(d,'ideas/i'),{status:'reviewed'});return b.commit()};
before(async()=>{env=await init({projectId:'demo-parakh',firestore:{rules:readFileSync('firestore.rules','utf8'),host:'127.0.0.1',port:8080}})});
after(()=>env.cleanup());
beforeEach(async()=>{await env.clearFirestore();await seed(async d=>{for(const[u,r]of[['f','founder'],['p','individual'],['e','expert'],['x','founder']])await setDoc(doc(d,'users',u),user(r));await setDoc(doc(d,'admins/a'),{});await setDoc(doc(d,'credentials/e'),cred());await setDoc(doc(d,'experts/e'),{v:1,checked:['Degree']})})});
const waiting=()=>seed(d=>setDoc(doc(d,'ideas/i'),idea('f',{status:'waiting'})));
const reviewed=(n=4)=>seed(async d=>{await setDoc(doc(d,'ideas/i'),idea('f',{status:'reviewed'}));await setDoc(doc(d,'reviews/i'),review('e',n))});
const listed=async()=>{await reviewed();await seed(d=>setDoc(doc(d,'listings/i'),listing()))};

test('profiles: own only, no email, signed-in readers',async()=>{
  await yes(setDoc(doc(as('n'),'users/n'),user('expert')));await no(setDoc(doc(as('n'),'users/f'),user('founder')));
  await no(setDoc(doc(as('n'),'users/n'),user('founder',{email:'a@b.c'})));await no(setDoc(doc(as('n'),'users/n'),user('founder',{link:'javascript:x'})));
  await no(getDoc(doc(env.unauthenticatedContext().firestore(),'users/f')));await no(getDocs(collection(as('n'),'users')));
  await yes(getDocs(query(collection(as('n'),'users'),where('listed','==',true))))});
test('nobody makes themselves an expert or admin',async()=>{
  await yes(setDoc(doc(as('x'),'credentials/x'),cred()));await no(setDoc(doc(as('x'),'experts/x'),{v:1,checked:[],at:now()}));await no(setDoc(doc(as('x'),'admins/x'),{}));
  await no(getDoc(doc(as('p'),'credentials/x')));await yes(getDocs(collection(as('a'),'credentials')));await no(getDocs(collection(as('p'),'credentials')));
  await yes(setDoc(doc(as('a'),'experts/x'),{v:1,checked:['Degree'],name:'x',field:'Food',years:5,at:now()}));await yes(getDoc(doc(as('p'),'credentials/x')))});
test('changed credentials are hidden until checked again',async()=>{
  await yes(getDoc(doc(as('p'),'credentials/e')));await no(setDoc(doc(as('e'),'credentials/e'),cred(1)));await yes(setDoc(doc(as('e'),'credentials/e'),cred(2)));await no(getDoc(doc(as('p'),'credentials/e')))});
test('certificate photos stay between expert and admin',async()=>{
  const p=d=>doc(d,'credentials/e/proofs/p1'),v={title:'BTech',image:'data:image/jpeg;base64,AAAA',at:now()};
  await yes(setDoc(p(as('e')),v));await yes(getDoc(p(as('a'))));await no(getDoc(p(as('p'))));await no(setDoc(p(as('e')),{...v,image:'data:text/html;base64,AAAA'}))});
test('ideas are private, experts see waiting ones only',async()=>{
  await yes(setDoc(doc(as('f'),'ideas/i'),idea('f')));await no(getDoc(doc(as('p'),'ideas/i')));await no(getDoc(doc(as('e'),'ideas/i')));
  await yes(updateDoc(doc(as('f'),'ideas/i'),{status:'waiting',sent:now()}));await yes(getDoc(doc(as('e'),'ideas/i')));await no(getDoc(doc(as('p'),'ideas/i')));
  await yes(getDocs(query(collection(as('e'),'ideas'),where('status','==','waiting'))));await no(getDocs(query(collection(as('p'),'ideas'),where('status','==','waiting'))));
  await no(updateDoc(doc(as('f'),'ideas/i'),{status:'reviewed'}))});
test('only checked experts score, once, with an honest total',async()=>{
  await waiting();await no(doReview(as('x')));await no(doReview(as('e'),4,{score:100}));await no(setDoc(doc(as('e'),'reviews/i'),review('e')));
  await yes(doReview(as('e')));await no(doReview(as('e'),5));await yes(getDoc(doc(as('f'),'reviews/i')));await no(getDoc(doc(as('p'),'reviews/i')));await yes(getDoc(doc(as('e'),'ideas/i')))});
test('experts cannot score their own idea',async()=>{await seed(d=>setDoc(doc(d,'ideas/i'),idea('e',{status:'waiting'})));await no(doReview(as('e'),4,{owner:'e'}))});
test('listing needs a real score of 60, and editing removes it',async()=>{
  await reviewed(2);await no(setDoc(doc(as('f'),'listings/i'),listing(40)));await no(setDoc(doc(as('f'),'listings/i'),listing(80)));
  await reviewed(3);await yes(setDoc(doc(as('f'),'listings/i'),listing(60)));await no(setDoc(doc(as('p'),'listings/i'),listing(60)));await no(updateDoc(doc(as('f'),'listings/i'),{name:'Other',at:now()}));
  const d=as('f');await no(updateDoc(doc(d,'ideas/i'),{line:'new',v:2,status:'draft'}));
  const b=writeBatch(d);b.delete(doc(d,'listings/i'));b.update(doc(d,'ideas/i'),{line:'new',v:2,status:'draft'});await yes(b.commit());await no(setDoc(doc(d,'listings/i'),listing(60,{line:'new'})))});
test('thanks only from the founder who was reviewed',async()=>{
  await reviewed();const t={expert:'e',from:'f',fromName:'founder',text:'Good',at:now()};await yes(setDoc(doc(as('f'),'thanks/i'),t));await no(setDoc(doc(as('x'),'thanks/i'),{...t,from:'x'}));await no(setDoc(doc(as('f'),'thanks/i'),{...t,expert:'p'}))});
test('matching: asked by either side, answered by the other',async()=>{
  await listed();const m=d=>doc(d,'matches/i_p');await no(setDoc(m(as('x')),match('x')));await no(setDoc(m(as('f')),match('f',{status:'matched'})));await no(setDoc(m(as('f')),match('f',{names:['founder','Fake']})));
  await yes(setDoc(m(as('f')),match('f')));await no(updateDoc(m(as('f')),{status:'matched'}));await no(getDoc(m(as('x'))));
  const msg=d=>addDoc(collection(d,'matches/i_p/messages'),{from:'p',text:'hi',at:now()});await no(msg(as('p')));
  await yes(updateDoc(m(as('p')),{status:'matched'}));await yes(msg(as('p')));await no(msg(as('f')));await no(getDocs(collection(as('x'),'matches/i_p/messages')));
  await yes(getDocs(query(collection(as('p'),'matches'),where('members','array-contains','p'))))});
test('an individual can ask, but not about an unlisted idea',async()=>{const m=d=>doc(d,'matches/i_p');await reviewed();await no(setDoc(m(as('p')),match('p')));await listed();await yes(setDoc(m(as('p')),match('p')));await yes(deleteDoc(m(as('p'))))});
test('joining needs both to say continue, and ratings stay hidden first',async()=>{
  await listed();await seed(d=>setDoc(doc(d,'matches/i_p'),match('f',{status:'matched'})));const m=d=>doc(d,'matches/i_p'),r=(d,u)=>doc(d,'matches/i_p/ratings',u),v={time:4,decide:4,clash:4,again:4,decision:'continue',at:now()};
  await no(setDoc(r(as('f'),'f'),v));await yes(updateDoc(m(as('f')),{status:'trial',started:now()}));await yes(setDoc(r(as('f'),'f'),v));await no(updateDoc(m(as('f')),{status:'joined'}));
  await no(getDoc(r(as('p'),'f')));await no(setDoc(r(as('p'),'f'),v));await yes(setDoc(r(as('p'),'p'),v));await yes(getDoc(r(as('p'),'f')));await no(setDoc(r(as('f'),'f'),{...v,decision:'part'}));await yes(updateDoc(m(as('p')),{status:'joined'}))});
test('reports reach admins only',async()=>{await yes(setDoc(doc(as('p'),'reports/r'),{by:'p',about:'f',name:'n',text:'t',at:now()}));await no(getDoc(doc(as('f'),'reports/r')));await yes(getDocs(collection(as('a'),'reports')))});
