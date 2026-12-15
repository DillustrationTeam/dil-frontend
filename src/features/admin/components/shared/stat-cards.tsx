import React from 'react';

export type StatTone = 'green' | 'red' | 'orange' | 'gray';

export interface StatCardItem {
  label: React.ReactNode;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: StatTone;
}

/** `.stats > .card.stat` grid — matches admin.html's `statCards()`. */
export function StatCards({ items }: { items: StatCardItem[] }) {
  if (!items.length) return null;

  return (
    <div className="stats">
      {items.map((item, index) => (
        <div className="card stat" key={index}>
          <div className="l">
            {item.icon ? <span className={`chipico${item.tone ? ` ${item.tone}` : ''}`}>{item.icon}</span> : null}
            {item.label}
          </div>
          <div className="v">{item.value}</div>
          {item.hint ? <div className="s">{item.hint}</div> : null}
        </div>
      ))}
    </div>
  );
}
