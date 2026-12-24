import { useSearchParams } from 'react-router-dom';
import { useStore } from '@/context/StoreContext';

export function PoliciesPage() {
  const { state } = useStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'privacy';

  const tabs = [
    { id: 'privacy', label: 'Privacy Policy', content: state.settings.privacyPolicy },
    { id: 'returns', label: 'Returns & Exchange', content: state.settings.returnPolicy },
    { id: 'terms', label: 'Terms & Conditions', content: state.settings.termsConditions },
  ];

  const current = tabs.find((t) => t.id === activeTab) ?? tabs[0]!;

  return (
    <main className="mx-auto min-h-[70vh] max-w-4xl px-4 py-10 sm:px-5 sm:py-12 lg:py-16">
      <div className="border-b border-[#e5dbd0] pb-8 text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#8a6b48]">
          Customer Care
        </p>
        <h1 className="mt-2 font-display text-3xl font-medium text-[#3b0a16] sm:text-5xl">
          Store Policies
        </h1>
      </div>

      <div className="mx-auto mt-8 flex w-fit max-w-full flex-wrap justify-center gap-1.5 bg-[#f3ede5] p-1">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSearchParams({ tab: tab.id })}
            className={`px-4 py-2 text-xs font-medium transition-colors ${
              current.id === tab.id
                ? 'bg-[#3b0a16] text-[#faf7f3]'
                : 'text-[#5c4c49] hover:text-[#231518]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <article className="mt-8 border border-[#e5dbd0] bg-white p-6 sm:p-10">
        <h2 className="font-display text-2xl font-semibold text-[#3b0a16] sm:text-3xl">{current.label}</h2>
        <p className="mt-4 whitespace-pre-line text-[14.5px] leading-relaxed text-[#544441] sm:text-[15px]">
          {current.content}
        </p>
      </article>
    </main>
  );
}
