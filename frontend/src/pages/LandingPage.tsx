import React, { useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';
import { ArrowDown, Check } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts';
import { SnakeField } from '../components/visual/SnakeField';

interface LandingPageProps {
  onStartAnalysing: () => void;
}

const ACID = '#D4FF3F';

const DEMO_SCENARIOS = [
  {
    id: 'revenue',
    label: 'Revenue',
    prompt: 'Which category generates the highest revenue?',
    sql: `SELECT category, ROUND(SUM(revenue), 2) AS revenue
FROM dataset GROUP BY category ORDER BY revenue DESC;`,
    insight: 'Electronics leads with 36.8% of total revenue and an 11.2% average discount.',
    type: 'bar' as const,
    data: [
      { name: 'Electronics', value: 134200 },
      { name: 'Home', value: 89400 },
      { name: 'Apparel', value: 61800 },
      { name: 'Fitness', value: 48200 },
      { name: 'Accessories', value: 31500 },
    ],
  },
  {
    id: 'trend',
    label: 'Trend',
    prompt: 'Show monthly revenue for the second half of the year',
    sql: `SELECT strftime(order_date, '%Y-%m') AS month,
  ROUND(SUM(revenue), 2) AS revenue
FROM dataset GROUP BY 1 ORDER BY 1;`,
    insight: 'Revenue climbed 26.1% in November and peaked in December.',
    type: 'area' as const,
    data: [
      { name: 'Jul', value: 42100 },
      { name: 'Aug', value: 45800 },
      { name: 'Sep', value: 51200 },
      { name: 'Oct', value: 58900 },
      { name: 'Nov', value: 74300 },
      { name: 'Dec', value: 81400 },
    ],
  },
  {
    id: 'outliers',
    label: 'Anomalies',
    prompt: 'Find unusual orders',
    sql: `-- python engine: IQR + IsolationForest(contamination=0.015)`,
    insight: '4 bulk orders (22–40 units at 30% off) sit more than 3σ above the mean.',
    type: 'bar' as const,
    data: [
      { name: '#4520', value: 14812 },
      { name: '#1689', value: 12940 },
      { name: '#0412', value: 9840 },
      { name: '#3104', value: 7620 },
    ],
  },
];

const STEPS = [
  {
    title: 'Upload',
    line: 'Drop a CSV or Excel file. It is validated and indexed into DuckDB on your machine.',
    log: [
      '→ sales_2025.xlsx  2.4 MB',
      '✓ parsed 5,200 rows × 11 columns',
      '✓ order_date detected as date',
      '✓ indexed into duckdb in 82ms',
    ],
  },
  {
    title: 'Profile',
    line: 'Types, missing values, duplicates and distributions are computed before you ask anything.',
    log: [
      'revenue      numeric   0 missing',
      'category     text      5 unique',
      'city         text      18 missing',
      '✓ quality score 99.5 / 100',
    ],
  },
  {
    title: 'Ask',
    line: 'Plain English goes in. A read-only SQL query or a statistical model comes out.',
    log: [
      '> which region grew fastest?',
      'SELECT region, SUM(revenue) ...',
      '✓ validated: read-only',
      '✓ 4 rows in 14ms',
    ],
  },
  {
    title: 'Act',
    line: 'Every chart shows its data and its query. Export the whole analysis as a PDF.',
    log: [
      '✓ chart: line, 24 points',
      '✓ insight grounded in results',
      '✓ report.pdf  (6 pages)',
      '→ ready to share',
    ],
  },
];

const CAPABILITIES = [
  { cmd: 'profile', desc: 'Distributions, quality score, missing values, duplicates.' },
  { cmd: 'sql', desc: 'Schema-aware DuckDB queries, validated read-only.' },
  { cmd: 'stats', desc: 'Correlation, regression, ANOVA, forecasting.' },
  { cmd: 'anomalies', desc: 'IQR and Isolation Forest outlier detection.' },
  { cmd: 'charts', desc: 'Line, bar, area, pie, scatter and heatmaps.' },
  { cmd: 'reports', desc: 'One-click PDF with metrics, charts and findings.' },
];

const PRICING = [
  {
    name: 'Starter',
    price: '$0',
    period: 'forever',
    features: ['5 datasets', 'Profiling and SQL', 'Built-in analysis engine', 'CSV and SVG export'],
  },
  {
    name: 'Pro',
    price: '$20',
    period: 'per month',
    features: ['Unlimited datasets', 'Groq, OpenAI or Claude', 'Anomalies and forecasting', 'PDF reports'],
    highlighted: true,
  },
  {
    name: 'Team',
    price: '$45',
    period: 'per seat / month',
    features: ['Shared workspaces', 'Custom model endpoints', 'Full SQL audit history', 'Priority support'],
  },
];

const reveal = {
  hidden: { opacity: 0, y: 32 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] as const } },
};

const glass = 'border border-white/[0.08] bg-white/[0.03] backdrop-blur-xl';

/* ---------------------------------- How We Work (scroll-scrubbed) ---------------------------------- */

const HowWeWork: React.FC = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end end'] });
  const lineScale = useSpring(scrollYProgress, { stiffness: 140, damping: 26 });

  useMotionValueEvent(scrollYProgress, 'change', (p) => {
    setActive(Math.min(STEPS.length - 1, Math.max(0, Math.floor(p * STEPS.length))));
  });

  return (
    <section id="how-we-work" ref={ref} className="relative" style={{ height: `${STEPS.length * 80}vh` }}>
      <div className="sticky top-14 flex h-[calc(100vh-3.5rem)] items-center">
        <div className="mx-auto grid w-full max-w-5xl gap-12 px-6 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <h2 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              From raw data to real insights.
            </h2>

            <div className="relative mt-10 pl-6">
              <div className="absolute top-0 bottom-0 left-0 w-px bg-white/10" />
              <motion.div
                style={{ scaleY: lineScale }}
                className="absolute top-0 bottom-0 left-0 w-px origin-top bg-[#D4FF3F]"
              />
              <div className="space-y-7">
                {STEPS.map((s, i) => (
                  <div key={s.title} className="relative">
                    <span
                      className={`absolute top-1.5 -left-[27px] h-[7px] w-[7px] rounded-full transition-colors duration-300 ${i <= active ? 'bg-[#D4FF3F]' : 'bg-zinc-700'
                        }`}
                    />
                    <div
                      className={`text-lg font-medium transition-colors duration-300 ${i === active ? 'text-white' : 'text-zinc-600'
                        }`}
                    >
                      {s.title}
                    </div>
                    <AnimatePresence initial={false}>
                      {i === active && (
                        <motion.p
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.3 }}
                          className="mt-1 max-w-sm overflow-hidden text-sm leading-relaxed text-zinc-400"
                        >
                          {s.line}
                        </motion.p>
                      )}
                    </AnimatePresence>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center lg:col-span-7">
            <div className={`w-full overflow-hidden rounded-2xl ${glass} shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)]`}>
              <div className="flex items-center gap-1.5 border-b border-white/[0.07] px-4 py-3">
                <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                <span className="ml-3 font-mono text-xs text-zinc-500">
                  atomai {STEPS[active].title.toLowerCase()}
                </span>
              </div>
              <div className="min-h-[260px] p-6">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={active}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.25 }}
                    className="space-y-3 font-mono text-sm"
                  >
                    {STEPS[active].log.map((line, i) => (
                      <motion.div
                        key={line}
                        initial={{ opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.08 * i, duration: 0.25 }}
                        className={line.startsWith('✓') ? 'text-[#D4FF3F]' : 'text-zinc-300'}
                      >
                        {line}
                      </motion.div>
                    ))}
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

/* ---------------------------------------------- Page ---------------------------------------------- */

export const LandingPage: React.FC<LandingPageProps> = ({ onStartAnalysing }) => {
  const [activeScenario, setActiveScenario] = useState(0);
  const scenario = DEMO_SCENARIOS[activeScenario];

  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 180, damping: 28 });

  const heroRef = useRef<HTMLElement>(null);
  const { scrollYProgress: heroProgress } = useScroll({ target: heroRef, offset: ['start start', 'end start'] });
  const heroOpacity = useTransform(heroProgress, [0, 0.7], [1, 0]);
  const heroY = useTransform(heroProgress, [0, 1], [0, 80]);

  return (
    <main className="min-h-screen text-zinc-100">
      <motion.div
        style={{ scaleX: progress }}
        className="fixed top-0 right-0 left-0 z-50 h-[2px] origin-left bg-[#D4FF3F]"
      />

      {/* Navbar */}
      <nav className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#0B0B0C]/60 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-6">
          <a href="#" className="flex items-center gap-2 text-sm font-semibold tracking-tight text-white">
            <span className="h-2 w-2 rounded-full bg-[#D4FF3F] shadow-[0_0_12px_#D4FF3F]" />
            AtomAI
          </a>

          <div className="hidden items-center gap-8 text-[13px] text-zinc-400 md:flex">
            <a href="#capabilities" className="transition hover:text-white">Capabilities</a>
            <a href="#workspace" className="transition hover:text-white">Workspace</a>
            <a href="#how-we-work" className="transition hover:text-white">How We Work</a>
            <a href="#pricing" className="transition hover:text-white">Pricing</a>
          </div>

          <button
            type="button"
            onClick={onStartAnalysing}
            className="rounded-md bg-[#D4FF3F] px-3.5 py-1.5 text-[13px] font-medium text-black transition hover:bg-[#c4ef2f]"
          >
            Start Analysing
          </button>
        </div>
      </nav>

      {/* Hero / Intro */}
      <section ref={heroRef} className="relative h-[calc(100vh-3.5rem)] overflow-hidden">
        <div className="dot-grid absolute inset-0" />
        <SnakeField className="absolute inset-0 h-full w-full" />

        <motion.div
          style={{ opacity: heroOpacity, y: heroY }}
          className="pointer-events-none relative mx-auto flex h-full max-w-5xl flex-col justify-center px-6"
        >
          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-3xl text-5xl leading-[1.04] font-semibold tracking-[-0.035em] text-white sm:text-7xl"
          >
            Your data has answers.
            <br />
            <span className="text-zinc-500">Let AI find them.</span>
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="mt-7 max-w-md text-base leading-relaxed text-zinc-400"
          >
            Upload a spreadsheet. Ask a question. Get the query, the chart and the answer.
          </motion.p>
        </motion.div>

        <motion.a
          href="#workspace"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.9 }}
          className="absolute bottom-8 left-1/2 flex -translate-x-1/2 items-center justify-center rounded-full border border-white/10 bg-white/[0.03] p-2.5 text-zinc-400 backdrop-blur-md transition hover:text-white"
          aria-label="Scroll down"
        >
          <ArrowDown className="h-4 w-4 animate-bounce" />
        </motion.a>
      </section>

      {/* Workspace preview */}
      <section id="workspace" className="mx-auto max-w-5xl scroll-mt-14 px-6 py-28">
        <motion.div variants={reveal} initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.2 }}>
          <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
            <h2 className="max-w-md text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              Ask once. See the work.
            </h2>
            <div className={`flex rounded-lg p-1 ${glass}`}>
              {DEMO_SCENARIOS.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveScenario(idx)}
                  className={`rounded-md px-3.5 py-1 text-xs transition ${activeScenario === idx ? 'bg-white/10 text-white' : 'text-zinc-500 hover:text-zinc-300'
                    }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className={`overflow-hidden rounded-2xl ${glass} shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)]`}>
            <div className="grid divide-y divide-white/[0.07] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
              <div className="flex flex-col lg:col-span-5">
                <div className="border-b border-white/[0.07] p-6">
                  <AnimatePresence mode="wait">
                    <motion.p
                      key={scenario.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="text-lg leading-snug font-medium text-white"
                    >
                      {scenario.prompt}
                    </motion.p>
                  </AnimatePresence>
                </div>
                <div className="flex-1 bg-black/25 p-6">
                  <pre className="overflow-x-auto font-mono text-xs leading-relaxed text-zinc-400">
                    {scenario.sql}
                  </pre>
                </div>
                <div className="border-t border-white/[0.07] p-6">
                  <p className="text-sm leading-relaxed text-zinc-300">
                    <span className="mr-2 text-[#D4FF3F]">→</span>
                    {scenario.insight}
                  </p>
                </div>
              </div>

              <div className="p-6 lg:col-span-7">
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    {scenario.type === 'area' ? (
                      <AreaChart data={scenario.data}>
                        <defs>
                          <linearGradient id="acidFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={ACID} stopOpacity={0.35} />
                            <stop offset="100%" stopColor={ACID} stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#71717A' }} tickLine={false} axisLine={false} />
                        <YAxis tick={{ fontSize: 11, fill: '#71717A' }} tickLine={false} axisLine={false} />
                        <Area type="monotone" dataKey="value" stroke={ACID} fill="url(#acidFill)" strokeWidth={2} />
                      </AreaChart>
                    ) : (
                      <BarChart data={scenario.data}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#71717A' }} tickLine={false} axisLine={false} />
                        <YAxis tick={{ fontSize: 11, fill: '#71717A' }} tickLine={false} axisLine={false} />
                        <Bar dataKey="value" fill={ACID} fillOpacity={0.85} radius={[4, 4, 0, 0]} />
                      </BarChart>
                    )}
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </section>

      <HowWeWork />

      {/* Capabilities */}
      <section id="capabilities" className="mx-auto max-w-5xl scroll-mt-14 px-6 py-28">
        <motion.div variants={reveal} initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.2 }}>
          <h2 className="mb-12 max-w-md text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            What it actually does.
          </h2>

          <div className="border-t border-white/[0.08]">
            {CAPABILITIES.map(({ cmd, desc }, i) => (
              <motion.div
                key={cmd}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.5 }}
                transition={{ duration: 0.4, delay: i * 0.05 }}
                className="group flex flex-col gap-1 border-b border-white/[0.08] py-5 transition-colors sm:flex-row sm:items-baseline sm:gap-10"
              >
                <code className="shrink-0 font-mono text-base text-zinc-300 transition-colors group-hover:text-[#D4FF3F] sm:w-40">
                  {cmd}
                </code>
                <span className="text-base text-zinc-400">{desc}</span>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="mx-auto max-w-5xl scroll-mt-14 px-6 py-28">
        <motion.div variants={reveal} initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.2 }}>
          <h2 className="mb-12 text-3xl font-semibold tracking-tight text-white sm:text-4xl">Pricing</h2>

          <div className={`grid overflow-hidden rounded-2xl md:grid-cols-3 ${glass}`}>
            {PRICING.map((tier, i) => (
              <div
                key={tier.name}
                className={`relative flex flex-col p-8 ${i > 0 ? 'border-t border-white/[0.07] md:border-t-0 md:border-l' : ''} ${tier.highlighted ? 'bg-white/[0.04]' : ''
                  }`}
              >
                {tier.highlighted && <div className="absolute top-0 right-0 left-0 h-px bg-[#D4FF3F]" />}
                <span className="text-sm text-zinc-400">{tier.name}</span>
                <div className="mt-4 flex items-baseline gap-2">
                  <span className="text-4xl font-semibold tracking-tight text-white">{tier.price}</span>
                  <span className="text-xs text-zinc-500">{tier.period}</span>
                </div>
                <ul className="mt-8 space-y-3">
                  {tier.features.map((f) => (
                    <li key={f} className="flex items-center gap-2.5 text-sm text-zinc-300">
                      <Check className={`h-3.5 w-3.5 shrink-0 ${tier.highlighted ? 'text-[#D4FF3F]' : 'text-zinc-500'}`} />
                      {f}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </motion.div>
      </section>

      {/* Closing */}
      <section className="relative mx-auto max-w-5xl overflow-hidden px-6 py-32">
        <motion.h2
          variants={reveal}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.4 }}
          className="text-5xl font-semibold tracking-[-0.035em] text-white sm:text-7xl"
        >
          Make your data <span className="text-[#D4FF3F]">speak.</span>
        </motion.h2>
      </section>

      <footer className="mx-auto flex max-w-5xl flex-col items-start justify-between gap-4 border-t border-white/[0.06] px-6 py-10 sm:flex-row sm:items-center">
        <span className="text-xs text-zinc-600">© AtomAI</span>
        <div className="flex items-center gap-6 text-xs text-zinc-600">
          <a href="#capabilities" className="transition hover:text-zinc-300">Capabilities</a>
          <a href="#workspace" className="transition hover:text-zinc-300">Workspace</a>
          <a href="#how-we-work" className="transition hover:text-zinc-300">How We Work</a>
          <a href="#pricing" className="transition hover:text-zinc-300">Pricing</a>
          <a href="https://github.com" target="_blank" rel="noreferrer" className="transition hover:text-zinc-300">GitHub</a>
        </div>
      </footer>
    </main>
  );
};
