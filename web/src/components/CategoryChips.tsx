"use client";

import { categories } from "@/lib/data";

interface CategoryChipsProps {
  activeCategory: string;
  onCategoryChange: (category: string) => void;
}

export default function CategoryChips({
  activeCategory,
  onCategoryChange,
}: CategoryChipsProps) {
  return (
    <div className="flex gap-2 sm:gap-3 overflow-x-auto hide-scrollbar py-2.5 sm:py-3 px-2 sm:px-1">
      {categories.map((category) => (
        <button
          key={category}
          onClick={() => onCategoryChange(category)}
          className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-colors shrink-0 ${
            activeCategory === category
              ? "bg-chip-active-bg text-chip-active-text"
              : "bg-chip-bg text-foreground hover:bg-surface-hover"
          }`}
        >
          {category}
        </button>
      ))}
    </div>
  );
}
