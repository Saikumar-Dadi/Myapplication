import React, { useMemo, useState } from 'react';
import { GitBranch } from 'lucide-react';
import type { NoteLanguage } from '../types';

interface ConceptVisualizerProps {
  subject: string;
  topicTitle: string;
  language: NoteLanguage;
}

type Archetype = 'polity' | 'economy' | 'geography' | 'history' | 'general';

interface InteractiveNode {
  id: string;
  label: string;
  shortTag: string;
  hint: string;
}

function detectArchetype(subject: string, topicTitle: string): Archetype {
  const hay = `${subject} ${topicTitle}`.toLowerCase();
  if (
    /polity|constitut|governance|parliament|judiciar|federal|panchayat|article|ethics|public admin|bifurcation|right|directive|president|governor/.test(
      hay
    )
  ) {
    return 'polity';
  }
  if (
    /econom|bank|rbi|fiscal|monetary|budget|tax|gst|inflation|gdp|trade|niti|repo|finance|insurance|market|planning/.test(
      hay
    )
  ) {
    return 'economy';
  }
  if (
    /geograph|monsoon|climat|environ|ecolog|biodivers|river|soil|tectonic|cyclone|forest|carbon|water|disaster|mountain/.test(
      hay
    )
  ) {
    return 'geography';
  }
  if (
    /histor|culture|indus|vedic|maurya|gupta|mughal|gandhi|revolt|movement|heritage|art|architecture|telangana|andhra|ancient|medieval|modern|freedom/.test(
      hay
    )
  ) {
    return 'history';
  }
  return 'general';
}

function getArchetypeNodes(
  archetype: Archetype,
  language: NoteLanguage,
  topicTitle: string
): InteractiveNode[] {
  if (archetype === 'polity') {
    if (language === 'te_en') {
      return [
        {
          id: 'const',
          label: 'రాజ్యాంగం',
          shortTag: 'Supreme Law',
          hint: 'అధికార విభజనకు మరియు ప్రాథమిక నిర్మాణానికి మూలాధారం.',
        },
        {
          id: 'leg',
          label: 'శాసనసభ',
          shortTag: 'Law Making',
          hint: 'చట్టాలను రూపొందిస్తుంది మరియు కార్యనిర్వాహక వర్గాన్ని జవాబుదారీగా ఉంచుతుంది.',
        },
        {
          id: 'exec',
          label: 'కార్యనిర్వాహక',
          shortTag: 'Governance',
          hint: 'చట్టాలు, విధానాలు మరియు ప్రజా సంక్షేమ పథకాలను అమలు చేస్తుంది.',
        },
        {
          id: 'jud',
          label: 'న్యాయవ్యవస్థ',
          shortTag: 'Judicial Review',
          hint: 'రాజ్యాంగాన్ని పరిరక్షిస్తుంది, సమీక్ష ద్వారా సమతుల్యతను కాపాడుతుంది.',
        },
      ];
    }
    if (language === 'hi') {
      return [
        {
          id: 'const',
          label: 'संविधान',
          shortTag: 'Supreme Law',
          hint: 'शक्तियों के पृथक्करण और मूल ढांचे का सर्वोच्च स्रोत।',
        },
        {
          id: 'leg',
          label: 'विधायिका',
          shortTag: 'Law Making',
          hint: 'कानून बनाती है और कार्यपालिका की जवाबदेही तय करती है।',
        },
        {
          id: 'exec',
          label: 'कार्यपालिका',
          shortTag: 'Governance',
          hint: 'संसद के प्रति उत्तरदायी रहते हुए नीतियां लागू करती है।',
        },
        {
          id: 'jud',
          label: 'न्यायपालिका',
          shortTag: 'Judicial Review',
          hint: 'न्यायिक समीक्षा से संविधान और मौलिक अधिकारों की रक्षा करती है।',
        },
      ];
    }
    return [
      {
        id: 'const',
        label: 'Constitution',
        shortTag: 'Supreme Law',
        hint: 'Establishes separation of powers, federal balance & basic structure.',
      },
      {
        id: 'leg',
        label: 'Legislature',
        shortTag: 'Enacts Laws',
        hint: 'Debates bills, approves budgets & exercises parliamentary oversight.',
      },
      {
        id: 'exec',
        label: 'Executive',
        shortTag: 'Implements',
        hint: 'Executes policy & administration, collectively answerable to House.',
      },
      {
        id: 'jud',
        label: 'Judiciary',
        shortTag: 'Reviews',
        hint: 'Upholds constitutional supremacy via independent judicial review.',
      },
    ];
  }

  if (archetype === 'economy') {
    if (language === 'te_en') {
      return [
        {
          id: 'lever',
          label: 'విధాన సాధనం',
          shortTag: 'Policy Lever',
          hint: 'RBI రెపో రేటు / ప్రభుత్వ ద్రవ్య-ఆర్థిక విధాన చర్యలు.',
        },
        {
          id: 'liq',
          label: 'ద్రవ్య ప్రవాహం',
          shortTag: 'Liquidity',
          hint: 'బ్యాంకింగ్ రుణాలు, వడ్డీ రేట్లు మరియు పెట్టుబడి ప్రవాహాన్ని నియంత్రిస్తుంది.',
        },
        {
          id: 'out',
          label: 'వృద్ధి & ధరలు',
          shortTag: 'Growth & CPI',
          hint: 'GDP వృద్ధిని ప్రోత్సహిస్తూ ద్రవ్యోల్బణాన్ని స్థిరంగా ఉంచుతుంది.',
        },
      ];
    }
    if (language === 'hi') {
      return [
        {
          id: 'lever',
          label: 'नीतिगत उपकरण',
          shortTag: 'Policy Lever',
          hint: 'RBI रेपो दर या सरकार के राजकोषीय नीति निर्णय।',
        },
        {
          id: 'liq',
          label: 'बाज़ार तरलता',
          shortTag: 'Liquidity',
          hint: 'बैंकिंग ऋण लागत, मुद्रा आपूर्ति और निवेश प्रवाह को प्रभावित करता है।',
        },
        {
          id: 'out',
          label: 'विकास व मुद्रास्फीति',
          shortTag: 'Growth & CPI',
          hint: 'कीमतों की स्थिरता के साथ सतत आर्थिक विकास संतुलित करता है।',
        },
      ];
    }
    return [
      {
        id: 'lever',
        label: 'Policy Lever',
        shortTag: 'RBI / Fiscal',
        hint: 'Repo rate, CRR/SLR or Union Budget fiscal stance sets the impulse.',
      },
      {
        id: 'liq',
        label: 'Liquidity & Credit',
        shortTag: 'Transmission',
        hint: 'Channels borrowing cost, money supply & private capex flow.',
      },
      {
        id: 'out',
        label: 'Growth & Inflation',
        shortTag: 'Macro Outcome',
        hint: 'Balances real GDP expansion against CPI inflation target.',
      },
    ];
  }

  if (archetype === 'geography') {
    if (language === 'te_en') {
      return [
        {
          id: 'source',
          label: 'ఉష్ణ / సముద్ర మూలం',
          shortTag: 'Driver',
          hint: 'సౌర వికిరణం మరియు పీడన వ్యత్యాసం వాయు ప్రవాహాన్ని ప్రారంభిస్తాయి.',
        },
        {
          id: 'flow',
          label: 'ప్రసరణ & చలనం',
          shortTag: 'Circulation',
          hint: 'కొరియోలిస్ బలం మరియు భూస్వరూపాలు పవన/జల దిశను మారుస్తాయి.',
        },
        {
          id: 'impact',
          label: 'వర్షపాతం & పర్యావరణం',
          shortTag: 'Equilibrium',
          hint: 'రుతుపవన వర్షాలు, మట్టి మరియు జీవవైవిధ్య సమతుల్యత ఏర్పడుతుంది.',
        },
      ];
    }
    if (language === 'hi') {
      return [
        {
          id: 'source',
          label: 'तापीय / सागरीय स्रोत',
          shortTag: 'Driver',
          hint: 'सौर ऊर्जा और दाब प्रवणता वायु एवं जल चक्र को सक्रिय करते हैं।',
        },
        {
          id: 'flow',
          label: 'परिसंचरण तंत्र',
          shortTag: 'Circulation',
          hint: 'कोरिओलिस बल और स्थलाकृति प्रवाह की दिशा निर्धारित करते हैं।',
        },
        {
          id: 'impact',
          label: 'वर्षा व पारिस्थितिकी',
          shortTag: 'Equilibrium',
          hint: 'मानसून वितरण, मृदा और जैव-भूरासायनिक संतुलन बनता है।',
        },
      ];
    }
    return [
      {
        id: 'source',
        label: 'Thermal / Ocean',
        shortTag: 'Energy Driver',
        hint: 'Insolation & pressure gradient initiate atmospheric or oceanic flux.',
      },
      {
        id: 'flow',
        label: 'Wind & Uplift',
        shortTag: 'Circulation',
        hint: 'Coriolis deflection & relief steer moisture, jets & currents.',
      },
      {
        id: 'impact',
        label: 'Sink & Biome',
        shortTag: 'Cycle Return',
        hint: 'Precipitation, runoff & carbon sinks complete the earth cycle.',
      },
    ];
  }

  if (archetype === 'history') {
    if (language === 'te_en') {
      return [
        {
          id: 'h1',
          label: 'నేపథ్యం',
          shortTag: 'Phase I',
          hint: 'చారిత్రక పరిస్థితులు మరియు ప్రధాన సామాజిక-రాజకీయ కారణాలు.',
        },
        {
          id: 'h2',
          label: 'మలుపు తిప్పిన ఘట్టం',
          shortTag: 'Phase II',
          hint: 'ఉద్యమ దిశను మార్చిన కీలక సంఘటనలు మరియు నాయకత్వం.',
        },
        {
          id: 'h3',
          label: 'ప్రజా భాగస్వామ్యం',
          shortTag: 'Phase III',
          hint: 'విస్తృత ప్రజా సమీకరణ, తీర్మానాలు మరియు సంస్థాగత మార్పులు.',
        },
        {
          id: 'h4',
          label: 'చారిత్రక ఫలితం',
          shortTag: 'Legacy',
          hint: 'ఆధునిక భారత్ మరియు రాజ్యాంగ విలువలపై దీర్ఘకాలిక ప్రభావం.',
        },
      ];
    }
    if (language === 'hi') {
      return [
        {
          id: 'h1',
          label: 'पृष्ठभूमि',
          shortTag: 'Phase I',
          hint: 'प्रमुख ऐतिहासिक परिस्थितियां और मूल सामाजिक-आर्थिक कारण।',
        },
        {
          id: 'h2',
          label: 'निर्णायक मोड़',
          shortTag: 'Phase II',
          hint: 'आंदोलन और प्रशासन की दिशा बदलने वाली प्रमुख घटनाएं।',
        },
        {
          id: 'h3',
          label: 'जन-आंदोलन',
          shortTag: 'Phase III',
          hint: 'व्यापक जनभागीदारी, प्रमुख प्रस्ताव और संस्थागत सुधार।',
        },
        {
          id: 'h4',
          label: 'संवैधानिक विरासत',
          shortTag: 'Legacy',
          hint: 'आधुनिक भारत और शासन व्यवस्था पर दीर्घकालिक प्रभाव।',
        },
      ];
    }
    return [
      {
        id: 'h1',
        label: 'Origins',
        shortTag: 'Phase I',
        hint: 'Socio-political roots & structural triggers initiating the era.',
      },
      {
        id: 'h2',
        label: 'Turning Point',
        shortTag: 'Phase II',
        hint: 'Catalytic milestone shifting leadership, doctrine & strategy.',
      },
      {
        id: 'h3',
        label: 'Mass Shift',
        shortTag: 'Phase III',
        hint: 'Broad mobilization, charters & institutional transformation.',
      },
      {
        id: 'h4',
        label: 'Legacy',
        shortTag: 'Outcome',
        hint: 'Enduring imprint on Indian polity, society & exam questions.',
      },
    ];
  }

  const shortTopic =
    topicTitle.length > 26 ? `${topicTitle.slice(0, 24)}…` : topicTitle;
  if (language === 'te_en') {
    return [
      {
        id: 'g1',
        label: 'మూల కారణం',
        shortTag: 'Cause',
        hint: `${shortTopic}: ప్రాథమిక సూత్రం మరియు ప్రధాన అవసరాలు.`,
      },
      {
        id: 'g2',
        label: 'కార్యవిధానం',
        shortTag: 'Mechanism',
        hint: 'ముఖ్య ప్రక్రియ, సంస్థాగత అమలు మరియు సాంకేతిక అంశాలు.',
      },
      {
        id: 'g3',
        label: 'పరీక్షా ప్రభావం',
        shortTag: 'Impact',
        hint: 'ప్రయోజనాలు, సవాళ్లు మరియు ప్రిలిమ్స్-మెయిన్స్ అన్వయం.',
      },
    ];
  }
  if (language === 'hi') {
    return [
      {
        id: 'g1',
        label: 'मूल आधार',
        shortTag: 'Cause',
        hint: `${shortTopic}: बुनियादी सिद्धांत और मुख्य प्रेरक कारक।`,
      },
      {
        id: 'g2',
        label: 'कार्यप्रणाली',
        shortTag: 'Mechanism',
        hint: 'प्रमुख प्रक्रिया, तकनीकी ढांचा और कार्यान्वयन तंत्र।',
      },
      {
        id: 'g3',
        label: 'प्रभाव व अनुप्रयोग',
        shortTag: 'Impact',
        hint: 'व्यावहारिक परिणाम, चुनौतियां और परीक्षा-केंद्रित महत्व।',
      },
    ];
  }
  return [
    {
      id: 'g1',
      label: 'Core Cause',
      shortTag: 'Input',
      hint: `${shortTopic}: foundational concept & primary drivers.`,
    },
    {
      id: 'g2',
      label: 'Mechanism',
      shortTag: 'Process',
      hint: 'How rules, science, or institutions convert inputs into action.',
    },
    {
      id: 'g3',
      label: 'Exam Impact',
      shortTag: 'Outcome',
      hint: 'Real-world applications, edge traps & policy significance.',
    },
  ];
}

export const ConceptVisualizer: React.FC<ConceptVisualizerProps> = ({
  subject,
  topicTitle,
  language,
}) => {
  const archetype = useMemo(
    () => detectArchetype(subject, topicTitle),
    [subject, topicTitle]
  );
  const nodes = useMemo(
    () => getArchetypeNodes(archetype, language, topicTitle),
    [archetype, language, topicTitle]
  );

  const [activeId, setActiveId] = useState<string>(nodes[0]?.id ?? '');

  const selectedNode =
    nodes.find((n) => n.id === activeId) ?? nodes[0];

  const handleKeySelect = (
    e: React.KeyboardEvent<SVGGElement>,
    nodeId: string
  ) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setActiveId(nodeId);
    }
  };

  return (
    <section
      aria-label="Interactive Concept Flow"
      className="bg-white border border-slate-200 rounded-2xl px-4 py-3 max-h-[180px] flex flex-col justify-between gap-1.5 overflow-hidden"
    >
      <div className="flex items-center justify-between gap-2 min-h-[20px]">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
          <GitBranch className="w-3.5 h-3.5 text-indigo-700 shrink-0" aria-hidden="true" />
          <span>Interactive Concept Flow</span>
        </div>
        <span className="text-[11px] font-medium text-slate-500 truncate">
          Tap node to inspect
        </span>
      </div>

      {/* Compact SVG Diagram Stage */}
      <div className="w-full h-[96px] flex items-center justify-center">
        {archetype === 'polity' && (
          <svg
            viewBox="0 0 640 110"
            className="w-full h-full max-w-[600px]"
            role="group"
            aria-label="Constitutional checks and balances diagram"
          >
            <defs>
              <marker
                id="arrow-indigo"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="5"
                markerHeight="5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#4f46e5" />
              </marker>
            </defs>

            {/* Apex to 3 Pillars Animated Flow */}
            <path
              d="M 280 34 L 110 62"
              fill="none"
              stroke="#6366f1"
              strokeWidth="2"
              className="sankalp-flow-path"
              markerEnd="url(#arrow-indigo)"
            />
            <path
              d="M 320 38 L 320 62"
              fill="none"
              stroke="#6366f1"
              strokeWidth="2"
              className="sankalp-flow-path"
              markerEnd="url(#arrow-indigo)"
            />
            <path
              d="M 360 34 L 530 62"
              fill="none"
              stroke="#6366f1"
              strokeWidth="2"
              className="sankalp-flow-path"
              markerEnd="url(#arrow-indigo)"
            />
            {/* Horizontal Checks & Balances Connectors */}
            <path
              d="M 192 84 L 236 84"
              fill="none"
              stroke="#059669"
              strokeWidth="1.75"
              className="sankalp-flow-path"
            />
            <path
              d="M 404 84 L 448 84"
              fill="none"
              stroke="#059669"
              strokeWidth="1.75"
              className="sankalp-flow-path"
            />

            {/* Apex Node: Constitution */}
            {(() => {
              const n = nodes[0];
              const isSelected = selectedNode.id === n.id;
              return (
                <g
                  role="button"
                  tabIndex={0}
                  onClick={() => setActiveId(n.id)}
                  onKeyDown={(e) => handleKeySelect(e, n.id)}
                  className="cursor-pointer focus:outline-none"
                >
                  {isSelected && (
                    <rect
                      x="220"
                      y="3"
                      width="200"
                      height="34"
                      rx="10"
                      fill="none"
                      stroke="#6366f1"
                      strokeWidth="2"
                      className="sankalp-node-halo"
                    />
                  )}
                  <rect
                    x="224"
                    y="6"
                    width="192"
                    height="28"
                    rx="8"
                    fill={isSelected ? '#312e81' : '#eef2ff'}
                    stroke={isSelected ? '#312e81' : '#c7d2fe'}
                    strokeWidth="1.5"
                  />
                  <text
                    x="320"
                    y="24"
                    textAnchor="middle"
                    fill={isSelected ? '#ffffff' : '#1e1b4b'}
                    fontSize="12"
                    fontWeight="700"
                  >
                    {n.label}
                  </text>
                </g>
              );
            })()}

            {/* 3 Pillars */}
            {[
              { node: nodes[1], x: 28 },
              { node: nodes[2], x: 238 },
              { node: nodes[3], x: 448 },
            ].map(({ node, x }) => {
              const isSelected = selectedNode.id === node.id;
              return (
                <g
                  key={node.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setActiveId(node.id)}
                  onKeyDown={(e) => handleKeySelect(e, node.id)}
                  className="cursor-pointer focus:outline-none"
                >
                  {isSelected && (
                    <rect
                      x={x - 3}
                      y="61"
                      width="170"
                      height="44"
                      rx="11"
                      fill="none"
                      stroke="#4f46e5"
                      strokeWidth="2"
                      className="sankalp-node-halo"
                    />
                  )}
                  <rect
                    x={x}
                    y="64"
                    width="164"
                    height="38"
                    rx="9"
                    fill={isSelected ? '#4338ca' : '#f8fafc'}
                    stroke={isSelected ? '#4338ca' : '#cbd5e1'}
                    strokeWidth="1.5"
                  />
                  <text
                    x={x + 82}
                    y="81"
                    textAnchor="middle"
                    fill={isSelected ? '#ffffff' : '#0f172a'}
                    fontSize="11.5"
                    fontWeight="700"
                  >
                    {node.label}
                  </text>
                  <text
                    x={x + 82}
                    y="95"
                    textAnchor="middle"
                    fill={isSelected ? '#e0e7ff' : '#64748b'}
                    fontSize="9.5"
                    fontWeight="600"
                  >
                    {node.shortTag}
                  </text>
                </g>
              );
            })}
          </svg>
        )}

        {(archetype === 'economy' || archetype === 'general') && (
          <svg
            viewBox="0 0 640 104"
            className="w-full h-full max-w-[600px]"
            role="group"
            aria-label="Conceptual transmission flow diagram"
          >
            <defs>
              <marker
                id="arrow-flow"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="5"
                markerHeight="5"
                orient="auto-start-reverse"
              >
                <path
                  d="M 0 1 L 10 5 L 0 9 z"
                  fill={archetype === 'economy' ? '#059669' : '#4f46e5'}
                />
              </marker>
            </defs>

            {/* Forward Transmission Connectors */}
            <path
              d="M 184 48 L 228 48"
              fill="none"
              stroke={archetype === 'economy' ? '#059669' : '#4f46e5'}
              strokeWidth="2.2"
              className="sankalp-flow-path"
              markerEnd="url(#arrow-flow)"
            />
            <path
              d="M 404 48 L 448 48"
              fill="none"
              stroke={archetype === 'economy' ? '#059669' : '#4f46e5'}
              strokeWidth="2.2"
              className="sankalp-flow-path"
              markerEnd="url(#arrow-flow)"
            />
            {/* Subtle Feedback Arc */}
            <path
              d="M 532 76 Q 320 106 104 76"
              fill="none"
              stroke="#94a3b8"
              strokeWidth="1.5"
              className="sankalp-flow-path"
            />

            {[
              { node: nodes[0], x: 16 },
              { node: nodes[1], x: 234 },
              { node: nodes[2], x: 452 },
            ].map(({ node, x }, idx) => {
              const isSelected = selectedNode.id === node.id;
              const activeFill =
                archetype === 'economy'
                  ? idx === 2
                    ? '#065f46'
                    : '#047857'
                  : '#4338ca';
              return (
                <g
                  key={node.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setActiveId(node.id)}
                  onKeyDown={(e) => handleKeySelect(e, node.id)}
                  className="cursor-pointer focus:outline-none"
                >
                  {isSelected && (
                    <rect
                      x={x - 3}
                      y="17"
                      width="174"
                      height="60"
                      rx="13"
                      fill="none"
                      stroke={activeFill}
                      strokeWidth="2"
                      className="sankalp-node-halo"
                    />
                  )}
                  <rect
                    x={x}
                    y="20"
                    width="168"
                    height="54"
                    rx="11"
                    fill={isSelected ? activeFill : '#f8fafc'}
                    stroke={isSelected ? activeFill : '#cbd5e1'}
                    strokeWidth="1.5"
                  />
                  <text
                    x={x + 84}
                    y="43"
                    textAnchor="middle"
                    fill={isSelected ? '#ffffff' : '#0f172a'}
                    fontSize="12"
                    fontWeight="700"
                  >
                    {node.label}
                  </text>
                  <text
                    x={x + 84}
                    y="60"
                    textAnchor="middle"
                    fill={isSelected ? '#d1fae5' : '#64748b'}
                    fontSize="10"
                    fontWeight="600"
                  >
                    {node.shortTag}
                  </text>
                </g>
              );
            })}
          </svg>
        )}

        {archetype === 'geography' && (
          <svg
            viewBox="0 0 640 108"
            className="w-full h-full max-w-[600px]"
            role="group"
            aria-label="Environmental circulation cycle diagram"
          >
            <defs>
              <marker
                id="arrow-geo"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="5"
                markerHeight="5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#0284c7" />
              </marker>
            </defs>

            {/* Curved Circulation Vectors */}
            <path
              d="M 164 46 Q 238 8 308 32"
              fill="none"
              stroke="#0284c7"
              strokeWidth="2"
              className="sankalp-flow-path"
              markerEnd="url(#arrow-geo)"
            />
            <path
              d="M 404 34 Q 468 12 522 46"
              fill="none"
              stroke="#0284c7"
              strokeWidth="2"
              className="sankalp-flow-path"
              markerEnd="url(#arrow-geo)"
            />
            <path
              d="M 476 78 Q 320 108 164 78"
              fill="none"
              stroke="#059669"
              strokeWidth="2"
              className="sankalp-flow-path"
              markerEnd="url(#arrow-geo)"
            />

            {[
              { node: nodes[0], x: 18, y: 38 },
              { node: nodes[1], x: 234, y: 14 },
              { node: nodes[2], x: 452, y: 38 },
            ].map(({ node, x, y }) => {
              const isSelected = selectedNode.id === node.id;
              return (
                <g
                  key={node.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setActiveId(node.id)}
                  onKeyDown={(e) => handleKeySelect(e, node.id)}
                  className="cursor-pointer focus:outline-none"
                >
                  {isSelected && (
                    <rect
                      x={x - 3}
                      y={y - 3}
                      width="174"
                      height="48"
                      rx="22"
                      fill="none"
                      stroke="#0284c7"
                      strokeWidth="2"
                      className="sankalp-node-halo"
                    />
                  )}
                  <rect
                    x={x}
                    y={y}
                    width="168"
                    height="42"
                    rx="19"
                    fill={isSelected ? '#0369a1' : '#f0f9ff'}
                    stroke={isSelected ? '#0369a1' : '#bae6fd'}
                    strokeWidth="1.5"
                  />
                  <text
                    x={x + 84}
                    y={y + 19}
                    textAnchor="middle"
                    fill={isSelected ? '#ffffff' : '#0c4a6e'}
                    fontSize="11.5"
                    fontWeight="700"
                  >
                    {node.label}
                  </text>
                  <text
                    x={x + 84}
                    y={y + 33}
                    textAnchor="middle"
                    fill={isSelected ? '#bae6fd' : '#0284c7'}
                    fontSize="9.5"
                    fontWeight="600"
                  >
                    {node.shortTag}
                  </text>
                </g>
              );
            })}
          </svg>
        )}

        {archetype === 'history' && (
          <svg
            viewBox="0 0 640 104"
            className="w-full h-full max-w-[600px]"
            role="group"
            aria-label="Chronological milestone timeline"
          >
            {/* Horizontal Chronological Spine */}
            <line
              x1="60"
              y1="32"
              x2="580"
              y2="32"
              stroke="#cbd5e1"
              strokeWidth="2.5"
            />
            <line
              x1="60"
              y1="32"
              x2="580"
              y2="32"
              stroke="#d97706"
              strokeWidth="2.5"
              className="sankalp-flow-path"
            />

            {nodes.map((node, idx) => {
              const cx = 80 + idx * 160;
              const isSelected = selectedNode.id === node.id;
              return (
                <g
                  key={node.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setActiveId(node.id)}
                  onKeyDown={(e) => handleKeySelect(e, node.id)}
                  className="cursor-pointer focus:outline-none"
                >
                  {isSelected && (
                    <circle
                      cx={cx}
                      cy="32"
                      r="16"
                      fill="#f59e0b"
                      className="sankalp-node-halo"
                    />
                  )}
                  <circle
                    cx={cx}
                    cy="32"
                    r="11"
                    fill={isSelected ? '#b45309' : '#ffffff'}
                    stroke={isSelected ? '#b45309' : '#d97706'}
                    strokeWidth="2.5"
                  />
                  <text
                    x={cx}
                    y="36"
                    textAnchor="middle"
                    fill={isSelected ? '#ffffff' : '#92400e'}
                    fontSize="10"
                    fontWeight="700"
                  >
                    {idx + 1}
                  </text>
                  <rect
                    x={cx - 66}
                    y="52"
                    width="132"
                    height="40"
                    rx="9"
                    fill={isSelected ? '#78350f' : '#fffbeb'}
                    stroke={isSelected ? '#78350f' : '#fde68a'}
                    strokeWidth="1.25"
                  />
                  <text
                    x={cx}
                    y="69"
                    textAnchor="middle"
                    fill={isSelected ? '#ffffff' : '#451a03'}
                    fontSize="11"
                    fontWeight="700"
                  >
                    {node.label}
                  </text>
                  <text
                    x={cx}
                    y="83"
                    textAnchor="middle"
                    fill={isSelected ? '#fde68a' : '#b45309'}
                    fontSize="9"
                    fontWeight="600"
                  >
                    {node.shortTag}
                  </text>
                </g>
              );
            })}
          </svg>
        )}
      </div>

      {/* Single-line Selected Node Caption (zero bloat) */}
      <div className="text-xs text-slate-700 truncate flex items-center gap-1.5 min-h-[20px]">
        <span className="font-semibold text-indigo-700 shrink-0">
          {selectedNode.label}:
        </span>
        <span className="truncate">{selectedNode.hint}</span>
      </div>
    </section>
  );
};
