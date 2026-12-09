// Obsidian Titanium section heading: 18px semibold left, mono action right
export default function SectionHead({ children, action, onAction }) {
  return (
    <div className="mb-3 mt-1 flex items-baseline justify-between px-0.5">
      <h2 className="text-[18px] font-semibold tracking-tight text-[#e5e2e1]">{children}</h2>
      {action && (
        <button
          className="cursor-pointer font-mono text-[11px] font-medium uppercase tracking-[0.05em] text-[#8e9195] hover:text-[#c5c6cb]"
          onClick={onAction}
        >
          {action}
        </button>
      )}
    </div>
  );
}
