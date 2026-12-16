import React, { useCallback, useEffect, useRef, useState } from 'react';
import { invoke } from '@forge/bridge';

// Circuit Tutor V4.8 — self-contained Forge Custom UI front end.
// Circuit calculations stay local. Completed practice summaries are saved via Forge KVS.
const C = { ink: '#172b4d', muted: '#52627a', blue: '#1559b7', pale: '#edf4ff', line: '#d5deeb', green: '#176b46', red: '#ae332c', gold: '#9a570c', paper: '#ffffff' };
const card = { background: C.paper, border: `1px solid ${C.line}`, borderRadius: 12, padding: 16, minWidth: 0, boxSizing: 'border-box' };
const field = { width: '100%', boxSizing: 'border-box', padding: '9px 10px', border: `1px solid ${C.line}`, borderRadius: 7, fontSize: 15, background: C.paper, color: C.ink };
const heading = { fontSize: 17, margin: '0 0 8px', color: C.ink };
const initial = { nodal: { v: '12', r1: '2', r2: '4' }, mesh: { v: '12', r1: '2', r2: '4', r3: '6' }, supernode: {v:'12',r1:'2',r2:'4'}, supermesh:{v:'12',r1:'2',r2:'4',j:'1'}, thevenin:{v:'12',r1:'2',r2:'4',rl:'6'}, norton:{v:'12',r1:'2',r2:'4',rl:'6'} };
const lessons = {
  nodal:{title:'Nodal Analysis',law:'KCL · Node voltage',description:'Find unknown node voltages using Kirchhoff’s Current Law.'},
  mesh:{title:'Mesh Analysis',law:'KVL · Mesh currents',description:'Find loop currents using Kirchhoff’s Voltage Law.'},
  supernode:{title:'Supernode',law:'KCL · Voltage constraint',description:'Analyze two unknown nodes connected by a floating voltage source.'},
  supermesh:{title:'Supermesh',law:'KVL · Current constraint',description:'Analyze adjacent meshes that share an ideal current source.'},
  thevenin:{title:'Thevenin’s Theorem',law:'Equivalent voltage source',description:'Replace a linear DC network with a voltage source and a series resistance.'},
  norton:{title:'Norton’s Theorem',law:'Equivalent current source',description:'Replace a linear DC network with a current source and a parallel resistance.'}
};
const fieldNames = {v:'Source voltage (V)',r1:'R1 (Ω)',r2:'R2 (Ω)',r3:'R3 (Ω)',j:'Current source (A), downward',rl:'Load RL (Ω)'};
const signed = k => k==='v' || k==='j';
// Text inputs preserve intermediate drafts such as '-' and '1.' while editing.
const validNumber = value => /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(String(value ?? '').trim()) && Number.isFinite(Number(value));
const isEquivalent = l => l==='thevenin' || l==='norton';
// Practice answers use three decimal places, rounding half away from zero.
const answerDecimals = 3;
const answerScale = 10 ** answerDecimals;
const roundedAnswer = n => {
  const scaled = Math.abs(n) * answerScale;
  return Math.sign(n) * Math.round(scaled + Number.EPSILON * scaled) / answerScale;
};
const answerDisplay = n => (roundedAnswer(n) || 0).toFixed(answerDecimals);
const matchesAnswer = (input, expected) => validNumber(input) && roundedAnswer(Number(input)) === roundedAnswer(expected);
const fmt = n => Number.isFinite(n) ? String(Number(n.toFixed(3))) : '—';
const term = n => n < 0 ? `(${fmt(n)})` : fmt(n);
const rand = (lo, hi) => Math.floor(Math.random() * (hi - lo + 1)) + lo;

function solve(lesson, p) {
  const keys = Object.keys(initial[lesson]);
  if (!keys.every(k => validNumber(p[k]) && (signed(k) || Number(p[k]) > 0))) return null;
  const v = Number(p.v), a = Number(p.r1), b = Number(p.r2), c = Number(p.r3);
  if (lesson === 'nodal') {
    const vn = v / (1 + a / b);
    const iIn = (v - vn) / a, iOut = vn / b;
    return [vn, iIn, iOut].every(Number.isFinite) ? { v, a, b, vn, iIn, iOut } : null;
  }
  if (lesson==='supernode') {
    const v1=-v*(a/(a+b)), v2=v*(b/(a+b));
    const out1=v1/a, out2=v2/b;
    return [v1,v2,out1,out2].every(Number.isFinite)?{v,a,b,v1,v2,out1,out2}:null;
  }
  if (lesson==='supermesh') {
    const j=Number(p.j), i1=(v+b*j)/(a+b), i2=(v-a*j)/(a+b);
    return [i1,i2].every(Number.isFinite)?{v,a,b,j,i1,i2}:null;
  }
  if (isEquivalent(lesson)) {
    const rl=Number(p.rl), vt=v/(1+a/b), rt=1/(1/a+1/b), isc=v/a, il=vt/(rt+rl), vl=il*rl;
    return rt>0 && [vt,rt,isc,il,vl].every(Number.isFinite)?{v,a,b,rl,vt,rt,isc,il,vl}:null;
  }
  const det = a*b + a*c + b*c;
  const i1 = v*(b+c)/det, i2 = v*b/det;
  return det > 0 && Number.isFinite(det) && [i1,i2].every(Number.isFinite) ? { v,a,b,c,det,i1,i2,shared:i1-i2 } : null;
}

function Button({ children, onClick, active = false, disabled = false, primary = false }) {
  return <button type="button" onClick={onClick} disabled={disabled} style={{ border: `1px solid ${active || primary ? C.blue : C.line}`, borderRadius: 8, padding: '9px 13px', fontSize: 14, fontWeight: 600, cursor: disabled ? 'default' : 'pointer', background: primary ? C.blue : active ? C.pale : C.paper, color: primary ? '#fff' : active ? C.blue : C.ink, opacity: disabled ? .5 : 1 }}>{children}</button>;
}

// A visible clockwise reference arrow for both mesh lessons.
function MeshArrow({ x, y, label, color }) {
  return <g transform={`translate(${x} ${y})`}>
    <path d="M26 -15 A30 30 0 1 1 0 -30 M-9 -36 L0 -30 L-9 -24"
      stroke={color} strokeWidth="3.2" strokeLinecap="round"
      strokeLinejoin="round" fill="none" />
    <text x="0" y="6" textAnchor="middle" fill={color}
      fontSize="19" fontWeight="700">{label}</text>
  </g>;
}

function Circuit({ lesson, p }) {
  if (lesson !== 'nodal' && lesson !== 'mesh') return <AdvancedCircuit lesson={lesson} p={p}/>;
  const isNodal = lesson === 'nodal';
  return <svg viewBox="0 0 440 245" width="100%" role="img" aria-label={isNodal ? 'Voltage source, R1 from source to node V1, R2 from V1 to ground.' : 'Two clockwise meshes, source and R1 on the left, shared R2 in the middle, R3 on the right.'} style={{ display: 'block', maxWidth: 620, margin: '0 auto', background: '#f8faff', borderRadius: 9 }}>
    {isNodal ? <>
      <g stroke={C.ink} strokeWidth="2.4" fill="none" strokeLinejoin="round" strokeLinecap="round">
        <path d="M70 97 V50 H135 l7 -9 14 18 14 -18 14 18 14 -18 14 18 7 -9 H345 V85 l-9 7 18 14 -18 14 18 14 -18 14 18 14 -9 7 V200 H70 V143" />
        <circle cx="70" cy="120" r="23" />
        <path d="M345 200 V211 M330 211 H360 M335 218 H355 M340 225 H350" />
        <path d="M245 39 H280 l-7 -5 M280 39 l-7 5" stroke={C.blue} />
        <path d="M330 66 V82 l-5 -7 M330 82 l5 -7" stroke={C.blue} />
      </g>
      <circle cx="345" cy="50" r="5" fill={C.blue} /><circle cx="345" cy="200" r="4" fill={C.ink} />
      <g fill={C.ink} fontSize="14" fontFamily="Arial, sans-serif">
        <text x="65" y="115">+</text><text x="65" y="135">−</text>
        <text x="8" y="124">{p.v || '—'} V</text>
        <text x="177" y="25" textAnchor="middle">R₁ = {p.r1 || '—'} Ω</text>
        <text x="358" y="121">R₂</text><text x="358" y="140">{p.r2 || '—'} Ω</text>
        <text x="345" y="31" textAnchor="middle" fontWeight="bold" fill={C.blue}>V₁</text>
        <text x="365" y="224">GND</text>
        <text x="259" y="31" fill={C.blue} fontSize="12">Iin</text><text x="300" y="77" fill={C.blue} fontSize="12">Iout</text>
      </g>
    </> : <>
      <g stroke={C.ink} strokeWidth="2.4" fill="none" strokeLinejoin="round" strokeLinecap="round">
        <path d="M55 97 V50 H100 l6 -9 12 18 12 -18 12 18 12 -18 12 18 6 -9 H220 H265 l6 -9 12 18 12 -18 12 18 12 -18 12 18 6 -9 H385 V200 H55 V143" />
        <circle cx="55" cy="120" r="23" />
        <path d="M220 50 V85 l-9 7 18 14 -18 14 18 14 -18 14 18 14 -9 7 V200" />

      </g>

      <circle cx="220" cy="50" r="4" fill={C.ink} /><circle cx="220" cy="200" r="4" fill={C.ink} />
      <g fill={C.ink} fontSize="14" fontFamily="Arial, sans-serif">
        <text x="50" y="115">+</text><text x="50" y="135">−</text>
        <text x="8" y="160">{p.v || '—'} V</text>
        <text x="135" y="25" textAnchor="middle">R₁ = {p.r1 || '—'} Ω</text>
        <text x="305" y="25" textAnchor="middle">R₃ = {p.r3 || '—'} Ω</text>
        <text x="234" y="83" textAnchor="middle">R₂</text><text x="234" y="181" textAnchor="middle">{p.r2 || '—'} Ω</text>
        <text x="220" y="224" textAnchor="middle" fontSize="12">Shared branch: downward is positive</text>
      </g>
      <MeshArrow x={135} y={125} label="I₁" color={C.blue}/>
      <MeshArrow x={300} y={125} label="I₂" color={C.gold}/>
    </>}
  </svg>;
}

// Native React fraction layout; no external math library or Forge permission.
function Fraction({ top, bottom }) {
  return <span style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'stretch', textAlign: 'center', verticalAlign: 'middle', lineHeight: 1.2, whiteSpace: 'nowrap', fontWeight: 500 }}>
    <span style={{ padding: '1px 5px 4px', borderBottom: '1.5px solid currentColor' }}>{top}</span>
    <span style={{ padding: '4px 5px 1px' }}>{bottom}</span>
  </span>;
}

function Equation({ children }) {
  return <span style={{ display: 'inline-flex', alignItems: 'center', flexWrap: 'wrap', gap: '5px 8px', fontFamily: 'Cambria Math, STIX Two Math, Georgia, serif', fontSize: '1.16em', lineHeight: 1.4, fontWeight: 500, maxWidth: '100%' }}>{children}</span>;
}

function stepsFor(lesson, s) {
  if (lesson!=='nodal' && lesson!=='mesh') return advancedSteps(lesson,s);
  if (lesson === 'nodal') return [
    ['Identify the reference node', 'The bottom wire is ground (0 V). The top of the source is at the source voltage. V₁ is the unknown node.'],
    ['Apply Kirchhoff’s Current Law', 'Assume both resistor currents leave V₁. A negative result simply means the actual direction is opposite.', <Equation><Fraction top={`V₁ − ${term(s.v)}`} bottom={fmt(s.a)}/><span>+</span><Fraction top="V₁" bottom={fmt(s.b)}/><span>= 0</span></Equation>],
    ['Rearrange and solve', 'Multiply by R₁R₂, then collect the terms in V₁.', <Equation><span>{fmt(s.b)}(V₁ − {term(s.v)}) + {fmt(s.a)}V₁ = 0</span></Equation>, <Equation><span>({fmt(s.a)} + {fmt(s.b)})V₁ = {term(s.v)} × {fmt(s.b)}</span></Equation>, <Equation><span>V₁ =</span><Fraction top={`${term(s.v)} × ${fmt(s.b)}`} bottom={`${fmt(s.a)} + ${fmt(s.b)}`}/><span>≈ {fmt(s.vn)} V</span></Equation>],
    ['Verify the result', 'Take Iin from the source toward V₁, and Iout from V₁ toward ground. They are equal by KCL.', <Equation><span>I<sub>in</sub> =</span><Fraction top="Vₛ − V₁" bottom="R₁"/><span>≈ {fmt(s.iIn)} A</span></Equation>, <Equation><span>I<sub>out</sub> =</span><Fraction top="V₁" bottom="R₂"/><span>≈ {fmt(s.iOut)} A</span></Equation>]
  ];
  return [
    ['Assign mesh currents', 'Choose clockwise I₁ and I₂. Across shared R₂, I₁ flows downward and I₂ upward.'],
    ['Apply Kirchhoff’s Voltage Law', 'Write one equation for each loop. The shared resistor contributes opposite signs in the two loops.', <Equation><span>({fmt(s.a)} + {fmt(s.b)})I₁ − {fmt(s.b)}I₂ = {fmt(s.v)}</span></Equation>, <Equation><span>−{fmt(s.b)}I₁ + ({fmt(s.b)} + {fmt(s.c)})I₂ = 0</span></Equation>],
    ['Solve the simultaneous equations', 'Eliminate one variable or use the 2 × 2 determinant method.', <Equation><span>D = R₁R₂ + R₁R₃ + R₂R₃ ≈ {fmt(s.det)} Ω²</span></Equation>, <Equation><span>I₁ =</span><Fraction top="Vₛ(R₂ + R₃)" bottom="D"/><span>≈ {fmt(s.i1)} A</span></Equation>, <Equation><span>I₂ =</span><Fraction top="VₛR₂" bottom="D"/><span>≈ {fmt(s.i2)} A</span></Equation>],
    ['Verify the shared current', 'The actual current through R₂ is the difference of the two mesh currents. Negative means upward.', <Equation><span>I<sub>shared</sub> = I₁ − I₂ ≈ {fmt(s.shared)} A</span></Equation>]
  ];
}

// Keep the original question logic; render the same KCL choices as stacked fractions.
function PracticeOption({ lesson, stage, s, index, fallback }) {
  if (lesson !== 'nodal' || stage !== 0) return fallback;
  if (index === 3) return <Equation><Fraction top={`V₁ − ${term(s.v)}`} bottom={fmt(s.a)}/><span>−</span><Fraction top="V₁" bottom={fmt(s.b)}/><span>= 0</span></Equation>;
  const numerator = index === 0 ? `${term(s.v)} − V₁` : index === 1 ? `V₁ − ${term(s.v)}` : 'V₁';
  return <Equation><Fraction top={numerator} bottom={fmt(s.a)}/><span>+</span><Fraction top="V₁" bottom={fmt(s.b)}/><span>= 0</span></Equation>;
}

function StepCard({ step, index }) {
  return <div style={{ ...card, marginTop: 10 }}>
    <div style={{ fontSize: 12, fontWeight: 700, color: C.blue, letterSpacing: .4 }}>STEP {index + 1}</div>
    <h3 style={{ ...heading, marginTop: 5 }}>{step[0]}</h3>
    <p style={{ color: C.muted, margin: '0 0 8px', lineHeight: 1.5 }}>{step[1]}</p>
    {step.slice(2).map((line, i) => <div key={i} style={{ background: C.pale, borderRadius: 6, padding: '9px 11px', marginTop: 6, overflowWrap: 'anywhere', fontWeight: 600 }}>{line}</div>)}
  </div>;
}

function Learning({ lesson, p, onChange, onReset }) {
  const [step, setStep] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const goTo = n => { setShowAll(false); setStep(Math.max(0, Math.min(3, n))); };
  const s = solve(lesson, p);
  const fields = Object.keys(initial[lesson]).map(k=>[k,fieldNames[k]]);
  return <>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'flex-start' }}>
      <div style={{ ...card, flex: '1 1 330px' }}><h3 style={heading}>Circuit diagram</h3><Circuit lesson={lesson} p={p} /></div>
      <div style={{ ...card, flex: '1 1 175px' }}>
        <h3 style={heading}>Circuit parameters</h3>
        {fields.map(([key,label]) => <label key={key} style={{ display: 'block', color: C.muted, fontSize: 13, marginTop: 12 }}>{label}<input aria-label={label} type="text" inputMode="decimal" autoComplete="off" spellCheck={false} value={p[key]} onChange={e => { onChange(key, e.target.value.replace(/−/g, '-')); goTo(0); }} style={{ ...field, marginTop: 4 }} /></label>)}
        <div style={{ marginTop: 12 }}><Button onClick={() => { onReset(makeProblem(lesson, p)); goTo(0); }}>Randomize values</Button><div style={{fontSize:12,color:C.muted,marginTop:6}}>Generate a new set of manageable circuit values.</div></div>
      </div>
    </div>
    {s ? <div style={{ marginTop: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}><h3 style={heading}>Guided solution</h3><span style={{ color: C.muted, fontSize: 13 }}>{showAll ? 'All 4 steps' : `Step ${step + 1} of 4`}</span></div>
      <div style={{ height: 5, borderRadius: 8, background: C.line }}><div style={{ height: 5, borderRadius: 8, width: `${showAll ? 100 : (step+1)*25}%`, background: C.blue }} /></div>
      <div aria-live="polite">
        {showAll ? stepsFor(lesson, s).map((item,i) => <StepCard key={i} step={item} index={i} />) : <StepCard key={step} step={stepsFor(lesson,s)[step]} index={step} />}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}><Button disabled={step===0 || showAll} onClick={() => goTo(step-1)}>Previous</Button><Button primary disabled={step===3 || showAll} onClick={() => goTo(step+1)}>Next step</Button><Button onClick={() => setShowAll(old => !old)}>{showAll ? 'Back to step-by-step' : 'Show all steps'}</Button></div>
    </div> : <p role="alert" style={{ color: C.red }}>Enter a finite voltage and positive resistance values within a reasonable range.</p>}
  </>;
}

// Small, positive, classroom-friendly source and resistance values.
const voltagePool = [6,8,9,10,12,15,18,20,24];
const resistorPool = [2,3,4,5,6,8,10,12];
const loadPool = [4,5,6,8,10,12];
const currentPool = [0.5,1,1.5,2];
const pickValue = pool => String(pool[rand(0,pool.length-1)]);
function makeProblem(lesson, previous) {
  const p = { v: pickValue(voltagePool), r1: pickValue(resistorPool), r2: pickValue(resistorPool) };
  if (lesson === 'mesh') p.r3 = pickValue(resistorPool);
  if (lesson === 'supermesh') p.j = pickValue(currentPool);
  if (isEquivalent(lesson)) p.rl = pickValue(loadPool);
  // A new circuit must differ in at least one parameter, even if random picks repeat.
  if (previous && Object.keys(p).every(k => Number(p[k]) === Number(previous[k]))) {
    p.v = pickValue(voltagePool.filter(v => v !== Number(previous.v)));
  }
  return p;
}

// Shuffle original option IDs once per circuit, never on a render or answer check.
// Keeping IDs (rather than displayed positions) preserves the correct formula and score.
function shuffleChoices(previous, correct) {
  const order = [0,1,2,3];
  for (let i=order.length-1;i>0;i--) {
    const j=rand(0,i);
    [order[i],order[j]]=[order[j],order[i]];
  }
  if (previous && order.indexOf(correct) === previous.indexOf(correct)) {
    const from=order.indexOf(correct);
    const to=rand(1,3);
    const target=(from+to)%4;
    [order[from],order[target]]=[order[target],order[from]];
  }
  return order;
}

function questionFor(lesson, s, stage) {
  if (lesson!=='nodal' && lesson!=='mesh') return advancedQuestion(lesson,s,stage);
  if (lesson === 'nodal') {
    if (stage === 0) return { prompt: 'Which KCL equation is correct if both currents are assumed to leave V₁?', options: [`(${term(s.v)} − V₁)/${fmt(s.a)} + V₁/${fmt(s.b)} = 0`, `(V₁ − ${term(s.v)})/${fmt(s.a)} + V₁/${fmt(s.b)} = 0`, `V₁/${fmt(s.a)} + V₁/${fmt(s.b)} = 0`, `(V₁ − ${term(s.v)})/${fmt(s.a)} − V₁/${fmt(s.b)} = 0`], correct: 1, hint: 'Current from a node through a resistor is (starting voltage − ending voltage)/R. The other side of R₁ is Vs.', why: 'Both terms must start at V₁ when both currents are assumed to leave it.' };
    if (stage === 1) return { prompt: 'Find the node voltage V₁.', fields: [{ label:'V₁ (V)', value:s.vn }], hint: 'Multiply the KCL equation by R₁R₂, then isolate V₁.', why: 'V₁ = Vs × R₂ / (R₁ + R₂).' };
    return { prompt: 'Find the current flowing from V₁ toward ground through R₂.', fields:[{label:'Iout (A)',value:s.iOut}], hint: 'Ground is 0 V. Use the voltage difference across R₂.', why: 'Iout = (V₁ − 0)/R₂. It equals the incoming branch current.' };
  }
  if (stage === 0) return { prompt: 'What is the voltage drop across shared R₂ from top to bottom?', options:[`${fmt(s.b)}(I₁ + I₂)`,`${fmt(s.b)}I₁`,`${fmt(s.b)}(I₁ − I₂)`,`${fmt(s.b)}(I₂ − I₁)`],correct:2,hint:'Clockwise I₁ goes down the shared branch, while clockwise I₂ goes up.',why:'The currents oppose each other, so the downward current is I₁ − I₂.' };
  if (stage === 1) return { prompt:'Solve for both clockwise mesh currents.', fields:[{label:'I₁ (A)',value:s.i1},{label:'I₂ (A)',value:s.i2}], hint:`Use ${fmt(s.a+s.b)}I₁ − ${fmt(s.b)}I₂ = ${fmt(s.v)} and −${fmt(s.b)}I₁ + ${fmt(s.b+s.c)}I₂ = 0.`, why:'Solve the two KVL equations simultaneously, using elimination or the determinant.' };
  return { prompt:'Find the actual downward current through shared resistor R₂.',fields:[{label:'Ishared (A)',value:s.shared}],hint:'Subtract the mesh currents in the order specified by the downward direction.',why:'Ishared = I₁ − I₂, not I₁ + I₂.' };
}

// Show the worked solution using the same stacked fractions as Learning Mode.
function PracticeExplanation({ lesson, stage, s, q }) {
  const a=fmt(s.a), b=fmt(s.b), v=term(s.v);
  const eq=(text)=><Equation>{text}</Equation>;
  let lines=[];
  let explanation=q.why;
  if(lesson==='nodal') {
    if(stage===1) {
      explanation='Rearrange the KCL equation to isolate V₁, then substitute the circuit values.';
      lines=[<F before="V₁ =" top="Vₛ × R₂" bottom="R₁ + R₂"/>, <F before="V₁ =" top={`${v} × ${b}`} bottom={`${a} + ${b}`} after={`≈ ${fmt(s.vn)} V`}/>];
    } else if(stage===2) {
      explanation='Use Ohm’s law. The ground voltage is zero, and the outgoing current equals the incoming current.';
      lines=[<F before="Iout =" top="V₁ − 0" bottom="R₂"/>, <F before="Iout ≈" top={`${term(s.vn)} − 0`} bottom={b} after={`≈ ${fmt(s.iOut)} A`}/>];
    }
  } else if(lesson==='mesh') {
    if(stage===1) lines=[eq(`D = R₁R₂ + R₁R₃ + R₂R₃ = ${fmt(s.det)} Ω²`),<F before="I₁ =" top="Vₛ(R₂ + R₃)" bottom="D"/>,<F before="I₁ =" top={`${v} × (${b} + ${fmt(s.c)})`} bottom={fmt(s.det)} after={`≈ ${fmt(s.i1)} A`}/>,<F before="I₂ =" top="VₛR₂" bottom="D"/>,<F before="I₂ =" top={`${v} × ${b}`} bottom={fmt(s.det)} after={`≈ ${fmt(s.i2)} A`}/>];
    if(stage===2) lines=[eq(`Ishared = I₁ − I₂ ≈ ${term(s.i1)} − ${term(s.i2)} ≈ ${fmt(s.shared)} A`)];
  } else if(lesson==='supernode') {
    if(stage===1) lines=[<Equation><Fraction top="V₁" bottom={a}/><span>+</span><Fraction top="V₂" bottom={b}/><span>= 0</span></Equation>,eq(`V₂ − V₁ = ${fmt(s.v)} V`),<F before="V₁ =" top="−Vₛ × R₁" bottom="R₁ + R₂"/>,<F before="V₁ =" top={`−${v} × ${a}`} bottom={`${a} + ${b}`} after={`≈ ${fmt(s.v1)} V`}/>,eq(`V₂ = V₁ + Vₛ ≈ ${term(s.v1)} + ${v} ≈ ${fmt(s.v2)} V`)];
    if(stage===2) lines=[<F before="IR₁ =" top="V₁" bottom="R₁"/>,<F before="IR₁ ≈" top={term(s.v1)} bottom={a} after={`≈ ${fmt(s.out1)} A`}/>,<F before="IR₂ =" top="V₂" bottom="R₂"/>,<F before="IR₂ ≈" top={term(s.v2)} bottom={b} after={`≈ ${fmt(s.out2)} A`}/>];
  } else if(lesson==='supermesh') {
    if(stage===1) lines=[eq(`${a}I₁ + ${b}I₂ = ${fmt(s.v)}`),eq(`I₁ − I₂ = ${fmt(s.j)} A`),<F before="I₁ =" top={`${v} + ${b} × ${term(s.j)}`} bottom={`${a} + ${b}`} after={`≈ ${fmt(s.i1)} A`}/>,<F before="I₂ =" top={`${v} − ${a} × ${term(s.j)}`} bottom={`${a} + ${b}`} after={`≈ ${fmt(s.i2)} A`}/>];
    if(stage===2) lines=[eq(`Ishared = I₁ − I₂ = ${fmt(s.j)} A`)];
  } else if(isEquivalent(lesson)) {
    const th=lesson==='thevenin', rl=fmt(s.rl), symbol=th?'Rₜₕ':'Rₙ';
    if(stage===1) lines=th?[<F before="Vₜₕ =" top="Vₛ × R₂" bottom="R₁ + R₂"/>,<F before="Vₜₕ =" top={`${v} × ${b}`} bottom={`${a} + ${b}`} after={`≈ ${fmt(s.vt)} V`}/>]:[<F before="Iₙ =" top="Vₛ" bottom="R₁"/>,<F before="Iₙ =" top={v} bottom={a} after={`≈ ${fmt(s.isc)} A`}/>];
    if(stage===1) lines=[...lines,<F before={`${symbol} =`} top="R₁ × R₂" bottom="R₁ + R₂"/>,<F before={`${symbol} =`} top={`${a} × ${b}`} bottom={`${a} + ${b}`} after={`≈ ${fmt(s.rt)} Ω`}/>];
    if(stage===2) lines=[th?<F before="Iₗ =" top="Vₜₕ" bottom="Rₜₕ + RL"/>:<F before="Iₗ =" top="Iₙ × Rₙ" bottom="Rₙ + RL"/>,th?<F before="Iₗ ≈" top={term(s.vt)} bottom={`${fmt(s.rt)} + ${rl}`} after={`≈ ${fmt(s.il)} A`}/>:<F before="Iₗ ≈" top={`${term(s.isc)} × ${fmt(s.rt)}`} bottom={`${fmt(s.rt)} + ${rl}`} after={`≈ ${fmt(s.il)} A`}/>,eq(`Vₗ = Iₗ × RL ≈ ${term(s.il)} × ${rl} ≈ ${fmt(s.vl)} V`)];
  }
  return <div style={{marginTop:8,lineHeight:1.5}}>
    <div>{explanation}</div>
    {lines.map((line,i)=><div key={i} style={{marginTop:8,padding:'9px 10px',background:'rgba(255,255,255,.68)',borderRadius:6,overflowX:'auto'}}>{line}</div>)}
    {lines.length>0 && <div style={{marginTop:6,fontSize:12}}>Displayed intermediate values may be rounded; final answers use unrounded values.</div>}
  </div>;
}

function PracticeHint({ lesson, stage, q }) {
  if(lesson==='nodal' && stage===0) return <>
    Current through a resistor is the voltage difference divided by its resistance.
    <div style={{marginTop:6}}><F before="I =" top="Starting voltage − Ending voltage" bottom="R"/></div>
    <div style={{marginTop:6}}>The other side of R₁ is Vₛ.</div>
  </>;
  return q.hint;
}

function Practice({ lesson, onComplete, onDashboard }) {
  const [p,setP] = useState(() => makeProblem(lesson));
  const [optionOrder,setOptionOrder] = useState(() => shuffleChoices());
  const [stage,setStage] = useState(0);
  const [choice,setChoice] = useState(-1);
  const [answers,setAnswers] = useState({});
  const [hint,setHint] = useState(false);
  const [status,setStatus] = useState('');
  const [independent,setIndependent] = useState(0);
  const [finished,setFinished] = useState(false);
  const [firstTry,setFirstTry] = useState(0);
  const [saveState,setSaveState] = useState('idle');
  const tried = useRef(false);
  const saveLock = useRef(false);
  const completionId = useRef(null);
  const s = solve(lesson,p);
  const q = questionFor(lesson,s,stage);
  const locked = status === 'correct' || status === 'revealed';
  const filled = q.options ? choice >= 0 : q.fields.every((_,i) => validNumber(answers[i]));
  const resetAnswer = () => { tried.current=false; setChoice(-1); setAnswers({}); setHint(false); setStatus(''); };
  function check() {
    if (!filled || locked) return;
    const ok = q.options ? choice === q.correct : q.fields.every((f,i) => matchesAnswer(answers[i], f.value));
    setStatus(ok ? 'correct' : 'incorrect');
    if (ok) {
      setIndependent(n=>n+1);
      if (!tried.current) setFirstTry(n=>n+1);
    }
    tried.current=true;
  }
  async function advance() {
    if (!locked || finished || saveLock.current) return;
    if (stage !== 2) { setStage(n=>n+1); resetAnswer(); return; }
    saveLock.current = true;
    setSaveState('saving');
    try {
      if (!completionId.current) {
        completionId.current = Array.from(crypto.getRandomValues(new Uint8Array(16)), b=>b.toString(16).padStart(2,'0')).join('');
      }
      await onComplete({ id:completionId.current, solved:independent, firstTry });
      setSaveState('saved');
      setFinished(true);
    } catch (error) {
      setSaveState('error');
    } finally { saveLock.current = false; }
  }
  function newProblem() {
    if (saveLock.current) return;
    completionId.current=null;
    setSaveState('idle'); setFirstTry(0);
    const next=makeProblem(lesson,p);
    setP(next);
    const correct=questionFor(lesson,solve(lesson,next),0).correct;
    setOptionOrder(shuffleChoices(optionOrder,correct));
    setStage(0); setIndependent(0); setFinished(false); resetAnswer();
  }
  return <>
    <div style={card}><div style={{display:'flex', justifyContent:'space-between', alignItems:'center', flexWrap:'wrap', gap:8}}><h3 style={heading}>Practice circuit</h3><Button disabled={saveState==='saving'||saveState==='error'} onClick={newProblem}>New problem</Button></div><Circuit lesson={lesson} p={p}/></div>
    <div style={{...card,marginTop:14}}>
      {finished ? <section aria-label="Practice results">
        <h3 style={{...heading,color:C.green}}>Practice complete! Saved to your learning record.</h3>
        <div style={{textAlign:'center',padding:'24px 12px 20px'}}>
          <h2 style={{fontSize:20,margin:'0 0 4px'}}>Your Practice Score</h2>
          <div style={{color:C.muted,fontSize:13}}>{lessons[lesson].title}</div>
          <div style={{display:'flex',justifyContent:'center',margin:'16px 0'}}>
            <ScoreRing value={independent/3*100} size={220} label="Practice score" />
          </div>
          <div style={{fontSize:13,color:C.muted}}>Solved without revealing answers. Hints and retries are allowed.</div>
          <div style={{fontSize:13,color:C.muted,marginTop:8}}>First-check success: {percent(firstTry,3)}</div>
        </div>
        <div style={{display:'flex',gap:8,flexWrap:'wrap'}}><Button primary onClick={onDashboard}>View Learning Dashboard</Button><Button onClick={newProblem}>Try another circuit</Button></div>
      </section> : <>
        <div style={{display:'flex',justifyContent:'space-between',gap:8,flexWrap:'wrap',fontSize:13,color:C.muted}}><span>QUESTION {stage+1} / 3</span><span>Solved so far: {percent(independent,3)}</span></div>
        <div style={{height:5,background:C.line,borderRadius:8,margin:'8px 0 16px'}}><div style={{height:5,background:C.blue,borderRadius:8,width:`${stage/3*100}%`}}/></div>
        <div style={{color:C.blue,fontSize:12,fontWeight:700,marginBottom:5}}>{q.options?'MULTIPLE CHOICE · SELECT ONE':'NUMERICAL ANSWER'}</div>
        <h3 style={heading}>{q.prompt}</h3>
        {q.options ? <div role="group" aria-label="Answer choices">{optionOrder.map(i=><label key={i} style={{display:'flex',alignItems:'center',gap:8,padding:11,border:`1px solid ${choice===i?C.blue:C.line}`,background:choice===i?C.pale:C.paper,borderRadius:8,marginTop:8,cursor:locked?'default':'pointer'}}><input type="radio" name="practice-choice" checked={choice===i} disabled={locked} onChange={()=>{setChoice(i);setStatus('');}}/><PracticeOption lesson={lesson} stage={stage} s={s} index={i} fallback={q.options[i]}/></label>)}</div> : <>
          <p style={{fontSize:13,color:C.muted}}>Enter numbers only, in the units shown. Round final answers to 3 decimal places (e.g., 2.727). Keep full precision in intermediate calculations. Equivalent values such as 8 and 8.000 are accepted, as are more precise values that round to the same answer.</p>
          {q.fields.map((f,i)=><label key={i} style={{display:'block',marginTop:10,fontSize:14}}>{f.label}<input aria-label={f.label} type="text" inputMode="decimal" placeholder="e.g. 2.727" autoComplete="off" spellCheck={false} disabled={locked} value={answers[i]??''} onChange={e=>{const draft=e.target.value.replace(/−/g, '-');setAnswers(a=>({...a,[i]:draft}));setStatus('');}} style={{...field,marginTop:5}} /></label>)}
        </>}
        <div style={{display:'flex',gap:8,flexWrap:'wrap',marginTop:14}}><Button primary disabled={!filled||locked} onClick={check}>Check answer</Button><Button onClick={()=>setHint(h=>!h)}>{hint?'Hide hint':'Get a hint'}</Button><Button disabled={locked} onClick={()=>setStatus('revealed')}>Reveal answer</Button></div>
        {hint && <div style={{background:'#fff5de',padding:12,borderRadius:8,color:'#74430e',lineHeight:1.5,marginTop:12}}><strong>Hint:</strong> <PracticeHint lesson={lesson} stage={stage} q={q}/></div>}
        {status && <div role="status" style={{marginTop:12,padding:12,borderRadius:8,background:status==='incorrect'?'#fff1ef':'#e9f7ee',color:status==='incorrect'?C.red:C.green}}>
          {status==='incorrect' ? <><strong>Not quite. Try again.</strong><div style={{marginTop:4}}>{q.options?'Review the circuit and reference direction. Use the hint if needed.':'Check your calculation, sign, units and rounding to 3 decimal places. Use the hint if needed.'}</div></> : <><strong>{status==='correct'?'Correct!':'Solution revealed'}</strong><div style={{marginTop:6}}>{q.options?<PracticeOption lesson={lesson} stage={stage} s={s} index={q.correct} fallback={q.options[q.correct]}/>:q.fields.map(f=>`${f.label}: ${answerDisplay(f.value)}`).join(' · ')}</div><PracticeExplanation lesson={lesson} stage={stage} s={s} q={q}/></>}
        </div>}
        {locked && <div style={{marginTop:12}}><Button primary disabled={saveState==='saving'} onClick={advance}>{stage!==2?'Next question':saveState==='saving'?'Saving…':saveState==='error'?'Retry saving':'Finish practice'}</Button></div>}
        {saveState==='error' && <p role="alert" style={{color:C.red}}>Could not confirm the cloud save. Retry before leaving this practice; the same record will not be counted twice.</p>}
      </>}
    </div>
  </>;
}

// Reusable circuit symbols, all drawn locally as SVG.
function Resistor({x,y,length=100,vertical=false,label}) {
  const lead=(length-60)/2;
  return <g transform={`translate(${x} ${y})`}>
    <g transform={vertical?'rotate(90)':undefined} stroke={C.ink} fill="none" strokeWidth="2.4" strokeLinejoin="round"><path d={`M0 0 H${lead} l5 -8 10 16 10 -16 10 16 10 -16 10 16 5 -8 H${length}`}/></g>
    <text x={vertical?15:length/2} y={vertical?length/2+5:-14} textAnchor={vertical?'start':'middle'} fill={C.ink} fontSize="13">{label}</text>
  </g>;
}
function Ground({x,y}) {return <g stroke={C.ink} fill="none" strokeWidth="2"><path d={`M${x} ${y} v10 m-14 0 h28 m-23 6 h18 m-14 6 h10`}/></g>;}
function AdvancedCircuit({lesson,p}) {
  const val=k=>p[k]||'—';
  const line={stroke:C.ink,strokeWidth:2.4,fill:'none',strokeLinecap:'round',strokeLinejoin:'round'};
  const dot=(x,y)=><circle cx={x} cy={y} r="4" fill={C.blue}/>;
  const txt=(x,y,t,color=C.ink)=><text x={x} y={y} fontSize="13" fill={color} textAnchor="middle">{t}</text>;
  return <svg viewBox="0 0 460 245" width="100%" role="img" aria-label={lessons[lesson].description} style={{display:'block',maxWidth:660,margin:'0 auto',background:'#f8faff',borderRadius:9}}>
    {lesson==='supernode'? <>
      <rect x="55" y="17" width="350" height="76" rx="12" stroke={C.blue} strokeDasharray="6 5" fill="#edf4ff"/>
      <g {...line}><path d="M90 65 H207 M253 65 H370 M90 200 H370"/><circle cx="230" cy="65" r="23"/></g>
      <Resistor x={90} y={65} length={135} vertical label={`R₁ = ${val('r1')} Ω`}/><Resistor x={370} y={65} length={135} vertical label=""/>
      {txt(333,140,`R₂ = ${val('r2')} Ω`)}{txt(218,70,'−')}{txt(242,70,'+')}{txt(230,34,`${val('v')} V`)}
      {dot(90,65)}{dot(370,65)}{txt(90,51,'V₁',C.blue)}{txt(370,51,'V₂',C.blue)}{txt(151,86,'SUPERNODE',C.blue)}
      <Ground x={230} y={200}/>{txt(265,230,'GND')}
    </>:lesson==='supermesh'? <>
      <rect x="27" y="28" width="406" height="182" rx="14" stroke={C.blue} strokeDasharray="6 5" fill="none"/>
      <g {...line}><path d="M55 50 V102 M55 148 V195 H405 V50 M230 50 V102 M230 148 V195"/><circle cx="55" cy="125" r="23"/><circle cx="230" cy="125" r="23"/><path d="M230 107 V142 M222 132 L230 142 L238 132" stroke={C.blue} strokeWidth="3.2"/></g>
      <Resistor x={55} y={50} length={175} label={`R₁ = ${val('r1')} Ω`}/><Resistor x={230} y={50} length={175} label={`R₂ = ${val('r2')} Ω`}/>
      {txt(55,120,'+')}{txt(55,137,'−')}{txt(55,169,`${val('v')} V`)}{txt(230,164,`${val('j')} A`)}<MeshArrow x={140} y={125} label="I₁" color={C.blue}/><MeshArrow x={320} y={125} label="I₂" color={C.gold}/>{dot(230,50)}{dot(230,195)}{txt(230,232,'Dashed perimeter = supermesh',C.blue)}
    </>:<>
      <g {...line}><path d="M55 50 V97 M55 143 V200 H390 V175 M390 75 V50 H225"/><circle cx="55" cy="120" r="23"/></g>
      <Resistor x={55} y={50} length={170} label={`R₁ = ${val('r1')} Ω`}/><Resistor x={225} y={50} length={150} vertical label={`R₂ = ${val('r2')} Ω`}/><Resistor x={390} y={75} length={100} vertical label=""/>
      {txt(420,128,`RL`)}{txt(420,145,`${val('rl')} Ω`)}{txt(55,115,'+')}{txt(55,132,'−')}{txt(55,165,`${val('v')} V`)}
      {dot(225,50)}{dot(225,200)}{dot(340,50)}{dot(340,200)}{txt(340,37,'a (+)',C.blue)}{txt(340,219,'b (−)',C.blue)}<Ground x={225} y={200}/>
      <rect x="366" y="65" width="85" height="120" rx="8" stroke={C.blue} strokeDasharray="5 4" fill="none"/>
    </>}
  </svg>;
}
function EquivalentDiagram({lesson,s}) {
  const th=lesson==='thevenin';
  const line={stroke:C.ink,strokeWidth:2.4,fill:'none',strokeLinejoin:'round'};
  return <svg viewBox="0 0 460 235" width="100%" role="img" aria-label={th?'Thevenin voltage source in series with equivalent resistance and load':'Norton current source in parallel with equivalent resistance and load'} style={{display:'block',maxWidth:550,margin:'6px auto',background:'#f8faff',borderRadius:8}}>
    {th?<>
      <g {...line}><path d="M65 50 V97 M65 143 V195 H365 V50 H235"/><circle cx="65" cy="120" r="23"/></g>
      <Resistor x={65} y={50} length={170} label={`Rth = ${fmt(s.rt)} Ω`}/>
      <text x="65" y="115" textAnchor="middle" fill={C.ink}>+</text><text x="65" y="134" textAnchor="middle" fill={C.ink}>−</text>
      <text x="100" y="159" fill={C.ink} fontSize="13">Vth = {fmt(s.vt)} V</text>
    </>:<>
      <g {...line}><path d="M65 50 H365 M65 50 V97 M65 143 V195 H365"/><circle cx="65" cy="120" r="23"/><path d="M65 135 V105 m-6 8 l6 -8 6 8" stroke={C.blue}/></g>
      <Resistor x={215} y={50} length={145} vertical label={`Rn = ${fmt(s.rt)} Ω`}/>
      <text x="90" y="159" fill={C.ink} fontSize="13">In = {fmt(s.isc)} A</text>
      <circle cx="215" cy="50" r="4" fill={C.ink}/><circle cx="215" cy="195" r="4" fill={C.ink}/>
    </>}
    <Resistor x={365} y={50} length={145} vertical label=""/>
    <text x="380" y="120" fill={C.ink} fontSize="13">RL</text><text x="380" y="138" fill={C.ink} fontSize="13">{fmt(s.rl)} Ω</text>
    <circle cx="330" cy="50" r="4" fill={C.blue}/><circle cx="330" cy="195" r="4" fill={C.blue}/>
    <text x="330" y="36" textAnchor="middle" fill={C.blue} fontSize="13">a</text><text x="330" y="216" textAnchor="middle" fill={C.blue} fontSize="13">b</text>
  </svg>;
}
function F({top,bottom,before,after}) {return <Equation>{before&&<span>{before}</span>}<Fraction top={top} bottom={bottom}/>{after&&<span>{after}</span>}</Equation>;}
function advancedSteps(lesson,s) {
  const a=fmt(s.a),b=fmt(s.b),v=term(s.v);
  if(lesson==='supernode')return [
    ['Identify the supernode','An ideal voltage source connects V₁ and V₂, neither of which is ground. Enclose both nodes and the source in one boundary.','V₂ − V₁ = '+fmt(s.v)+' V'],
    ['Write KCL around the boundary','The source current stays inside the supernode. Only the two resistor currents cross its boundary.',<Equation><Fraction top="V₁" bottom={a}/><span>+</span><Fraction top="V₂" bottom={b}/><span>= 0</span></Equation>],
    ['Use the voltage constraint and solve','Substitute V₂ = V₁ + Vₛ into KCL, multiply by R₁R₂ and isolate V₁.',<Equation><span>{b}V₁ + {a}(V₁ + {v}) = 0</span></Equation>,<F before="V₁ =" top={`−${v} × ${a}`} bottom={`${a} + ${b}`} after={`≈ ${fmt(s.v1)} V`}/>,<Equation>V₂ = V₁ + Vₛ ≈ {fmt(s.v2)} V</Equation>],
    ['Verify both equations','The resistor currents are defined from each node toward ground. Their algebraic sum is zero.',<Equation><Fraction top={fmt(s.v1)} bottom={a}/><span>+</span><Fraction top={fmt(s.v2)} bottom={b}/><span>≈ 0 A</span></Equation>,<Equation>V₂ − V₁ = {fmt(s.v)} V</Equation>]
  ];
  if(lesson==='supermesh')return [
    ['Identify the supermesh','An ideal current source is shared by two meshes. Choose both mesh currents clockwise. Do not write KVL across the unknown voltage of the current source.'],
    ['Write outer-loop KVL and the current constraint','Follow the perimeter clockwise. The current source arrow points down; the shared branch current is I₁ − I₂.',<Equation>{a}I₁ + {b}I₂ = {v}</Equation>,<Equation>I₁ − I₂ = {fmt(s.j)} A</Equation>],
    ['Solve the two equations','Substitute I₂ = I₁ − Iₛ into the outer-loop equation.',<F before="I₁ =" top={`${v} + ${b} × ${term(s.j)}`} bottom={`${a} + ${b}`} after={`≈ ${fmt(s.i1)} A`}/>,<F before="I₂ =" top={`${v} − ${a} × ${term(s.j)}`} bottom={`${a} + ${b}`} after={`≈ ${fmt(s.i2)} A`}/>],
    ['Verify the result','Check the shared-branch current and the outer-loop voltage. Negative mesh current means counterclockwise.',<Equation>I₁ − I₂ = {fmt(s.j)} A</Equation>,<Equation>R₁I₁ + R₂I₂ = {fmt(s.v)} V</Equation>]
  ];
  const resistance=<F before={lesson==='thevenin'?'Rₜₕ =':'Rₙ ='} top={`${a} × ${b}`} bottom={`${a} + ${b}`} after={`≈ ${fmt(s.rt)} Ω`}/>;
  if(lesson==='thevenin')return [
    ['Disconnect the load','Remove RL from terminals a and b. Keep R₂ connected. The open-circuit terminal voltage is Vₜₕ.'],
    ['Find the open-circuit voltage','With RL removed, R₁ and R₂ form a voltage divider.',<F before="Vₜₕ =" top={`${v} × ${b}`} bottom={`${a} + ${b}`} after={`≈ ${fmt(s.vt)} V`}/>],
    ['Find the equivalent resistance','Set the independent ideal voltage source to zero (replace it with a short circuit). Looking into a–b, R₁ and R₂ are in parallel.',resistance],
    ['Reconnect the load to the equivalent','Use the Thevenin voltage source in series with Rₜₕ and RL. Define load current from a to b.',<EquivalentDiagram lesson={lesson} s={s}/>,<F before="Iₗ =" top="Vₜₕ" bottom="Rₜₕ + RL" after={`≈ ${fmt(s.il)} A`}/>,<Equation>Vₗ = Iₗ × RL ≈ {fmt(s.vl)} V</Equation>]
  ];
  return [
    ['Disconnect the load','Remove RL. The Norton equivalent is a current source in parallel with Rₙ across terminals a and b.'],
    ['Find short-circuit current','In the ideal circuit model, short a to b. R₂ has zero voltage; current through R₁ flows through the short from a to b.',<F before="Iₙ = Iₛ꜀ =" top={v} bottom={a} after={`≈ ${fmt(s.isc)} A`}/>],
    ['Find the equivalent resistance','Remove the short at the output, and set the independent ideal voltage source to zero. R₁ and R₂ are in parallel looking into a–b.',resistance],
    ['Reconnect the load to the Norton equivalent','The Norton source arrow is from b to a. Current divides between Rₙ and RL; define load current from a to b.',<EquivalentDiagram lesson={lesson} s={s}/>,<F before="Iₗ =" top="Iₙ × Rₙ" bottom="Rₙ + RL" after={`≈ ${fmt(s.il)} A`}/>,<Equation>Vₗ = Iₗ × RL ≈ {fmt(s.vl)} V</Equation>]
  ];
}
function advancedQuestion(lesson,s,stage) {
  const a=fmt(s.a),b=fmt(s.b);
  const numeric=(prompt,fields,hint,why)=>({prompt,fields:fields.map(([label,value])=>({label,value})),hint,why});
  if(lesson==='supernode') {
    if(stage===0)return {prompt:'Which equation describes the voltage source polarity?',options:[`V₁ − V₂ = ${fmt(s.v)} V`,`V₂ − V₁ = ${fmt(s.v)} V`,`V₁ + V₂ = ${fmt(s.v)} V`,`V₂ − V₁ = 0 V`],correct:1,hint:'Voltage is positive terminal minus negative terminal.',why:'The positive terminal is at V₂ and the negative terminal is at V₁.'};
    if(stage===1)return numeric('Find both node voltages.',[['V₁ (V)',s.v1],['V₂ (V)',s.v2]],'Use KCL for the entire boundary, plus the voltage-source constraint.','Substitute V₂ = V₁ + Vs and solve.');
    return numeric('Find both resistor currents, positive toward ground.',[['IR1 (A)',s.out1],['IR2 (A)',s.out2]],'Divide each signed node voltage by its own resistance.','The sum of the two outgoing currents is zero.');
  }
  if(lesson==='supermesh') {
    if(stage===0)return {prompt:'Which constraint matches the downward current source?',options:[`I₁ + I₂ = ${fmt(s.j)} A`,`I₂ − I₁ = ${fmt(s.j)} A`,`I₁ − I₂ = ${fmt(s.j)} A`,`I₁ − I₂ = 0 A`],correct:2,hint:'Clockwise I₁ is downward on the common branch.',why:'The two clockwise mesh currents oppose each other in the shared branch.'};
    if(stage===1)return numeric('Find both clockwise mesh currents.',[['I₁ (A)',s.i1],['I₂ (A)',s.i2]],`Use ${a}I₁ + ${b}I₂ = ${fmt(s.v)} and the current constraint.`, 'Substitute the current constraint into the outer-loop KVL equation.');
    return numeric('Find the actual downward shared-branch current.',[['Ishared (A)',s.j]],'Subtract I₂ from I₁.','The current source fixes this branch current.');
  }
  const th=lesson==='thevenin';
  if(stage===0)return th ? {
    prompt:'With RL removed, which procedure finds the Thevenin voltage Vₜₕ?',
    options:['Short terminals a and b and measure the short-circuit current.','Turn off the independent source and measure the equivalent resistance.','Keep the independent source active and find the open-circuit voltage from a to b.','Reconnect RL and find the loaded terminal voltage.'], correct:2,
    hint:'Think about the definition of the voltage source in the Thevenin equivalent, before a load is connected.',
    why:'Thevenin voltage is the open-circuit terminal voltage, with the original independent source active.'
  } : {
    prompt:'With RL removed, which procedure finds the Norton current Iₙ in the ideal circuit model?',
    options:['Keep the independent source active, short a–b, and find the current through the short from a to b.','Keep a–b open and find the terminal voltage.','Turn off the independent source and find the equivalent resistance.','Reconnect RL and find the current through the load.'], correct:0,
    hint:'Think about the terminal condition used to define the current source in the Norton equivalent.',
    why:'Norton current is the short-circuit current with the original independent source active. This is an ideal circuit analysis procedure.'
  };
  if(stage===1)return numeric(th?'With RL disconnected, find Vₜₕ and Rₜₕ.':'With RL disconnected, find Iₙ (from a to b through an ideal short) and Rₙ.',[[th?'Vₜₕ (V)':'Iₙ (A)',th?s.vt:s.isc],[th?'Rₜₕ (Ω)':'Rₙ (Ω)',s.rt]],th?'Use the unloaded voltage divider for Vₜₕ. Then turn off the voltage source to find the parallel resistance.':'The ideal short bypasses R₂ for Iₙ. Remove the short and turn off the voltage source to find the parallel resistance.',th?'Find the open-circuit voltage first, then calculate the equivalent parallel resistance.':'Find the short-circuit current first, then calculate the equivalent parallel resistance.');
  return numeric('Reconnect RL. Find the load current from a to b and the load voltage.',[['IL (A)',s.il],['VL (V)',s.vl]],th?'Use the series resistance Rₜₕ + RL.':'Use current division between Rₙ and RL.','Both equivalents predict the same current and voltage for the same load.');
}

// One immutable record per completed circuit. Retries use the same ID.
const emptyProgress = () => Object.fromEntries(Object.keys(lessons).map(k=>[k,{completed:0,solved:0,firstTry:0,best:0}]));
function summarize(records) {
  const result=emptyProgress();
  Object.values(records).forEach(r=>{
    if (!Object.prototype.hasOwnProperty.call(result,r.lesson)) return;
    const p=result[r.lesson];
    p.completed++; p.solved+=r.solved; p.firstTry+=r.firstTry; p.best=Math.max(p.best,r.solved);
  });
  return result;
}
function percent(n,d) { return d?`${Number((n/d*100).toFixed(1))}%`:'—'; }

// Reusable circular score; no external chart packages or new Forge permissions.
function scoreRingData(value) {
  const hasScore = typeof value === 'number' && Number.isFinite(value);
  const score = hasScore ? Math.max(0, Math.min(100, value)) : 0;
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const color = !hasScore ? C.muted : score === 100 ? C.green : score >= 70 ? C.blue : score >= 40 ? C.gold : C.red;
  return {hasScore, score, radius, circumference, offset: circumference * (1 - score / 100), color, text: hasScore ? percent(score,100) : '—'};
}
function ScoreRing({value, size=120, label='Score'}) {
  const {hasScore, score, radius, circumference, offset, color, text} = scoreRingData(value);
  return <div role="img" aria-label={`${label}: ${hasScore ? text : 'No recorded score'}`} style={{width:size,maxWidth:'100%',flexShrink:0,margin:0}}>
    <svg viewBox="0 0 100 100" width="100%" aria-hidden="true" focusable="false" style={{display:'block',overflow:'visible'}}>
      <circle cx="50" cy="50" r={radius} fill="none" stroke={C.line} strokeWidth="9" />
      {hasScore && score > 0 && <circle cx="50" cy="50" r={radius} fill="none" stroke={color} strokeWidth="9" strokeLinecap={score===100?'butt':'round'} strokeDasharray={`${circumference} ${circumference}`} strokeDashoffset={offset} transform="rotate(-90 50 50)" />}
      <text x="50" y="50" dy="0.35em" textAnchor="middle" fill={color} fontSize={text.length>4?21:25} fontWeight="700" style={{fontVariantNumeric:'tabular-nums'}}>{text}</text>
    </svg>
  </div>;
}

async function fetchRecords() {
  const records={};
  let cursor;
  do {
    const page=await invoke('getProgressPage',cursor?{cursor}:{});
    for(const r of page.records) records[r.id]=r;
    cursor=page.nextCursor;
  } while(cursor);
  return records;
}
function PrivacySettings({onDelete, busy}) {
  const [confirm,setConfirm]=useState(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState(false);
  async function remove() {
    setMessage(''); setError(false);
    try { await onDelete(); setConfirm(false); setMessage('Your saved learning data has been deleted from this installation.'); }
    catch { setError(true); setMessage('Deletion could not be confirmed. Please retry. If it was interrupted, the scheduled cleanup will also retry.'); }
  }
  return <section aria-label="Privacy settings" style={{...card,marginTop:16}}>
    <h3 style={heading}>Privacy Settings</h3>
    <p style={{color:C.muted}}>Your saved scores and learning history are stored in Atlassian Forge. The app also stores your Atlassian account ID for privacy reporting.</p>
    <p><a href="https://gist.github.com/uwuuuu121/bd13afde120739c54d34b20647457a09" target="_blank" rel="noreferrer" style={{color:C.blue}}>View privacy policy</a></p>
    <h4 style={{marginBottom:4}}>Delete my learning data</h4>
    <p style={{color:C.muted}}>Remove all saved circuits, scores and learning history for your account in this installation. This cannot be undone. Close other Circuit Tutor tabs before continuing.</p>
    {confirm ? <div style={{background:'#fff1ef',padding:12,borderRadius:8}}>
      <strong style={{color:C.red}}>Permanently delete your learning history?</strong>
      <div style={{display:'flex',gap:8,flexWrap:'wrap',marginTop:10}}><Button disabled={busy} onClick={()=>setConfirm(false)}>Cancel</Button><button type="button" disabled={busy} onClick={remove} style={{background:C.red,color:'#fff',border:0,borderRadius:7,padding:'10px 14px',fontWeight:700,cursor:busy?'wait':'pointer'}}>{busy?'Deleting…':'Confirm deletion'}</button></div>
    </div>:<button type="button" disabled={busy} onClick={()=>{setConfirm(true);setMessage('');}} style={{background:C.paper,color:C.red,border:`1px solid ${C.red}`,borderRadius:7,padding:'10px 14px',fontWeight:700,cursor:'pointer'}}>Delete my learning data</button>}
    {message&&<p role={error?'alert':'status'} style={{color:error?C.red:C.green}}>{message}</p>}
  </section>;
}
function Dashboard({results,records,loadState,onRefresh,onLesson,onDelete,deleting}) {
  const stats=Object.values(results);
  const total=stats.reduce((n,p)=>n+p.completed,0);
  const solved=stats.reduce((n,p)=>n+p.solved,0);
  const firstTry=stats.reduce((n,p)=>n+p.firstTry,0);
  const mastered=stats.filter(p=>p.best===3).length;
  const recent=Object.values(records).sort((a,b)=>b.savedAt.localeCompare(a.savedAt)).slice(0,10);
  const tiles=[['Chapters mastered',percent(mastered,6)],['Completed circuits',total],['First-check success',percent(firstTry,total*3)]];
  const overallScore=total ? solved/(total*3)*100 : null;
  return <section aria-label="Learning dashboard" style={{...card,marginTop:14}}>
    <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:10,flexWrap:'wrap'}}><div><h2 style={{fontSize:23,margin:'0 0 4px'}}>Your Learning Progress</h2><div style={{color:C.muted}}>Personal record · Atlassian cloud storage</div></div><Button disabled={loadState==='loading'||deleting} onClick={onRefresh}>{loadState==='loading'?'Loading…':'Refresh progress'}</Button></div>
    {loadState==='error' && <p role="alert" style={{color:C.red}}>Cloud history could not be loaded. The numbers below may be incomplete. Refresh to retry.</p>}
    {loadState==='loading' && <p role="status" style={{color:C.muted}}>Loading saved practice records…</p>}
    <div style={{...card,background:C.pale,marginTop:16,display:'flex',alignItems:'center',justifyContent:'center',gap:24,flexWrap:'wrap',padding:20}}>
      <ScoreRing value={overallScore} size={172} label="Overall average practice score" />
      <div style={{flex:'1 1 180px',minWidth:0}}>
        <h3 style={{...heading,fontSize:19}}>Overall Average Score</h3>
        <div style={{color:C.muted,fontSize:13}}>{total ? `Based on all ${total} completed ${total===1?'circuit':'circuits'}.` : 'Complete a practice circuit to see your average.'}</div>
        <div style={{color:C.muted,fontSize:12,marginTop:6}}>Percentage of steps solved without revealing an answer. Hints and retries are allowed.</div>
      </div>
    </div>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(135px,1fr))',gap:10,margin:'16px 0'}}>{tiles.map(([label,value])=><div key={label} style={{...card,background:C.pale,padding:12}}><div style={{fontSize:12,color:C.muted}}>{label}</div><div style={{fontSize:25,fontWeight:700,color:C.blue,marginTop:5}}>{loadState==='loading'&&!total?'—':value}</div></div>)}</div>
    <p style={{fontSize:12,color:C.muted}}>A chapter is mastered after one circuit with all 3 steps solved without revealing an answer. Hints and retries are allowed. First-check success counts steps answered correctly on the first check; revealed steps count as unsuccessful. Only finished circuits enter these statistics.</p>
    <h3 style={heading}>Chapter progress</h3>
    <div style={{fontSize:12,color:C.muted,marginBottom:4}}>Each ring shows the best score for that chapter, not its completion rate.</div>
    {Object.entries(lessons).map(([key,item])=>{const p=results[key];return <div key={key} style={{display:'flex',alignItems:'center',gap:14,padding:'12px 0',borderBottom:`1px solid ${C.line}`,flexWrap:'wrap'}}>
      <ScoreRing value={p.completed?p.best/3*100:null} size={84} label={item.title+' best practice score'} />
      <div style={{flex:'1 1 140px',minWidth:0}}>
        <strong>{item.title}</strong>
        <div style={{fontSize:12,color:C.muted,marginTop:4}}>{p.best===3?'Mastered':p.completed?'In progress':'Not started'} · Circuits: {p.completed}</div>
        <div style={{fontSize:12,color:C.muted,marginTop:3}}>First-check success: {percent(p.firstTry,p.completed*3)}</div>
      </div>
      <Button disabled={deleting} onClick={()=>onLesson(key)}>{p.completed?'Practice again':'Start practice'}</Button>
    </div>;})}
    <h3 style={{...heading,marginTop:18}}>Recent practice</h3>
    {!recent.length?<p style={{color:C.muted}}>No saved practice records to display yet. Complete a practice circuit to begin.</p>:recent.map(r=><div key={r.id} style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:10,flexWrap:'wrap',padding:'9px 0',borderBottom:`1px solid ${C.line}`}}><div><strong>{lessons[r.lesson].title}</strong><div style={{color:C.muted,fontSize:12}}>{new Date(r.savedAt).toLocaleString()}</div></div><span style={{color:r.solved===3?C.green:C.muted}}>{percent(r.solved,3)} · First check: {percent(r.firstTry,3)}</span></div>)}
    <PrivacySettings onDelete={onDelete} busy={deleting||loadState==='loading'}/>
  </section>;
}

function App() {
  const [lesson,setLesson] = useState('nodal');
  const [mode,setMode] = useState('learn');
  const [params,setParams] = useState(initial);
  const [records,setRecords] = useState({});
  const [loadState,setLoadState] = useState('loading');
  const [saving,setSaving] = useState(false);
  const [deleting,setDeleting] = useState(false);
  const revision=useRef(0);
  const deletionLock=useRef(false);
  const results=summarize(records);
  const info = lessons[lesson];
  const progress = results[lesson];
  const refresh = useCallback(async () => {
    if(deletionLock.current) return;
    const request=++revision.current;
    setLoadState('loading');
    try {
      const loaded=await fetchRecords();
      if(request!==revision.current) return;
      setRecords(loaded); setLoadState('ready');
    } catch (error) { if(request===revision.current) setLoadState('error'); }
  }, []);
  useEffect(()=>{ refresh(); },[refresh]); // Initial cloud load, independent of lesson navigation.
  async function saveCompletion(data) {
    setSaving(true);
    ++revision.current;
    try {
      const saved=await invoke('saveProgress',{...data,lesson});
      setRecords(old=>({...old,[saved.id]:saved}));
      await refresh();
    } finally { setSaving(false); }
  }
  async function deleteLearningData() {
    if(deletionLock.current||saving) throw new Error('Another operation is in progress.');
    deletionLock.current=true; ++revision.current; setDeleting(true);
    try {
      const response=await invoke('deleteMyLearningData',{confirmation:'DELETE'});
      if(response?.deleted!==true) throw new Error('Deletion not confirmed.');
      setRecords({}); setLoadState('ready');
    } catch(error) { setLoadState('error'); throw error; }
    finally { deletionLock.current=false; setDeleting(false); }
  }
  const selectLesson=key=>{setLesson(key);setMode('learn');};
  return <main style={{fontFamily:'Arial, sans-serif',fontSize:14,lineHeight:1.45,color:C.ink,background:'#f2f5fa',padding:16,borderRadius:12,boxSizing:'border-box',maxWidth:1100,margin:'0 auto'}}>
    <header style={{...card,background:'#173b73',color:'#fff',border:'none'}}>
      <div style={{fontSize:11,fontWeight:700,letterSpacing:1.6,color:'#c6dbff'}}>ENGINEERING LEARNING LAB</div>
      <h1 style={{fontSize:28,margin:'5px 0',color:'#fff'}}>Circuit Tutor</h1>
      <div style={{color:'#dce8ff'}}>Understand the circuit. Not just the answer.</div>
    </header>
    <nav aria-label="Lessons" style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(145px,1fr))',gap:8,margin:'14px 0'}}>{Object.entries(lessons).map(([key,item],i)=><Button key={key} disabled={saving||deleting} active={mode!=='dashboard'&&lesson===key} onClick={()=>selectLesson(key)}>{String(i+1).padStart(2,'0')} · {item.title}</Button>)}<Button disabled={saving||deleting} active={mode==='dashboard'} onClick={()=>setMode('dashboard')}>Learning Dashboard</Button></nav>
    {mode==='dashboard'? <Dashboard results={results} records={records} loadState={loadState} onRefresh={refresh} onDelete={deleteLearningData} deleting={deleting} onLesson={key=>{setLesson(key);setMode('practice');}}/> : <>
      <div style={{...card,marginBottom:14}}>
        <span style={{fontSize:12,fontWeight:700,color:C.blue}}>{info.law}</span>
        <h2 style={{fontSize:23,margin:'3px 0'}}>{info.title}</h2><p style={{margin:'0 0 12px',color:C.muted}}>{info.description}</p>
        <div style={{display:'flex',gap:8,flexWrap:'wrap'}}><Button disabled={saving||deleting} active={mode==='learn'} onClick={()=>setMode('learn')}>Learning Mode</Button><Button disabled={saving||deleting} active={mode==='practice'} onClick={()=>setMode('practice')}>Practice Mode</Button></div>
      </div>
      {mode==='learn' ? <Learning key={lesson} lesson={lesson} p={params[lesson]} onChange={(k,v)=>setParams(old=>({...old,[lesson]:{...old[lesson],[k]:v}}))} onReset={next=>setParams(old=>({...old,[lesson]:next}))}/> : <Practice key={lesson} lesson={lesson} onComplete={saveCompletion} onDashboard={()=>setMode('dashboard')}/>}
      <footer style={{...card,marginTop:14,fontSize:13,color:C.muted}}><strong style={{color:C.ink}}>Saved progress · {info.title}</strong><div style={{marginTop:4}}>{loadState==='loading'?'Loading…':`Completed circuits: ${progress.completed} · Average score: ${percent(progress.solved,progress.completed*3)}`}</div>{loadState==='error'&&<div role="alert" style={{color:C.red}}>History unavailable; open Dashboard to retry.</div>}<div style={{fontSize:12,marginTop:4}}>Finished circuits are saved to your Atlassian account in this installation. Unfinished practice is not saved.</div></footer>
    </>}
  </main>;
}

export default App;