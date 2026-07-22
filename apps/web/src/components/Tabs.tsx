interface TabsProps {
  tabs: string[];
  active: string;
  onChange: (tab: string) => void;
}

export function Tabs({ tabs, active, onChange }: TabsProps) {
  return (
    <div className="flex h-9 shrink-0 items-end border-b border-border px-1">
      {tabs.map((tab) => (
        <button
          key={tab}
          onClick={() => onChange(tab)}
          className={`-mb-px border-b-2 px-3 py-1.5 text-[12px] transition-colors ${
            tab === active
              ? "border-accent text-fg"
              : "border-transparent text-muted hover:text-fg"
          }`}
        >
          {tab}
        </button>
      ))}
    </div>
  );
}
