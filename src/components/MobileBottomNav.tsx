import React from 'react';
import { NavTab } from './Navbar';

interface MobileBottomNavProps {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  cardsDueCount: number;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  currentTab,
  onSelectTab,
  cardsDueCount,
}) => {
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-stone-200 md:hidden">
      <div className="grid grid-cols-5 items-center h-16 max-w-md mx-auto px-1">
        {/* Tab 1: Dashboard */}
        <button
          onClick={() => onSelectTab('dashboard')}
          className={`flex flex-col items-center justify-center min-h-[44px] py-1 cursor-pointer transition-colors ${
            currentTab === 'dashboard' ? 'text-indigo-950 font-bold' : 'text-stone-500 hover:text-stone-800'
          }`}
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
          </svg>
          <span className="text-[10px] mt-0.5 tracking-tight">Home</span>
        </button>

        {/* Tab 2: SRS Flashcards */}
        <button
          onClick={() => onSelectTab('srs')}
          className={`flex flex-col items-center justify-center min-h-[44px] py-1 cursor-pointer transition-colors relative ${
            currentTab === 'srs' ? 'text-indigo-950 font-bold' : 'text-stone-500 hover:text-stone-800'
          }`}
        >
          {cardsDueCount > 0 && (
            <span className="absolute top-1 right-2.5 w-2 h-2 bg-red-600 rounded-full" />
          )}
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
          </svg>
          <span className="text-[10px] mt-0.5 tracking-tight">SRS Cards</span>
        </button>

        {/* Tab 3: Mock Exams */}
        <button
          onClick={() => onSelectTab('mock-exams')}
          className={`flex flex-col items-center justify-center min-h-[44px] py-1 cursor-pointer transition-colors ${
            currentTab === 'mock-exams' ? 'text-indigo-950 font-bold' : 'text-stone-500 hover:text-stone-800'
          }`}
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          <span className="text-[10px] mt-0.5 tracking-tight">Exams</span>
        </button>

        {/* Tab 4: Study Deck */}
        <button
          onClick={() => onSelectTab('study')}
          className={`flex flex-col items-center justify-center min-h-[44px] py-1 cursor-pointer transition-colors ${
            currentTab === 'study' ? 'text-indigo-950 font-bold' : 'text-stone-500 hover:text-stone-800'
          }`}
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
          </svg>
          <span className="text-[10px] mt-0.5 tracking-tight">Study Deck</span>
        </button>

        {/* Tab 5: Pro / Trial */}
        <button
          onClick={() => onSelectTab('billing')}
          className={`flex flex-col items-center justify-center min-h-[44px] py-1 cursor-pointer transition-colors ${
            currentTab === 'billing' ? 'text-indigo-950 font-bold' : 'text-stone-500 hover:text-stone-800'
          }`}
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
          </svg>
          <span className="text-[10px] mt-0.5 tracking-tight">Trial / Pro</span>
        </button>
      </div>
    </nav>
  );
};
