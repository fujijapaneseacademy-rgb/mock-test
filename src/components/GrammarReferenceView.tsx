import React, { useState, useMemo } from 'react';
import { GrammarItem, JLPTLevel } from '../types';
import { grammarStudyList } from '../data/studyMaterialsData';
import { playJapaneseAudio } from '../utils/audioSpeech';

interface GrammarReferenceViewProps {
  initialLevel?: JLPTLevel;
  audioSpeed?: number;
  onSelectLevel?: (lvl: JLPTLevel) => void;
  onStartSRS?: () => void;
  onStartExam?: () => void;
}

export const GrammarReferenceView: React.FC<GrammarReferenceViewProps> = ({
  initialLevel,
  audioSpeed = 0.9,
  onSelectLevel,
  onStartSRS,
  onStartExam,
}) => {
  const [selectedLevelFilter, setSelectedLevelFilter] = useState<JLPTLevel | 'ALL'>(initialLevel || 'ALL');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [expandedCardId, setExpandedCardId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [bookmarkedIds, setBookmarkedIds] = useState<Record<string, boolean>>({});
  const [onlyBookmarked, setOnlyBookmarked] = useState<boolean>(false);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);

  const levels: (JLPTLevel | 'ALL')[] = ['ALL', 'N5', 'N4', 'N3', 'N2', 'N1'];

  // Extract unique categories across all grammar items
  const allCategories = useMemo(() => {
    const set = new Set<string>();
    grammarStudyList.forEach((item) => {
      if (item.category) set.add(item.category);
    });
    return Array.from(set);
  }, []);

  // Filter grammar list
  const filteredGrammar = useMemo(() => {
    return grammarStudyList.filter((item) => {
      // Level check
      if (selectedLevelFilter !== 'ALL' && item.level !== selectedLevelFilter) {
        return false;
      }
      // Category check
      if (selectedCategory !== 'ALL' && item.category !== selectedCategory) {
        return false;
      }
      // Bookmarked only
      if (onlyBookmarked && !bookmarkedIds[item.id]) {
        return false;
      }
      // Search query check
      if (searchQuery.trim() !== '') {
        const q = searchQuery.toLowerCase().trim();
        const matchesPattern = item.pattern.toLowerCase().includes(q);
        const matchesReading = item.reading.toLowerCase().includes(q);
        const matchesMeaning = item.meaning.toLowerCase().includes(q);
        const matchesStructure = item.structure.toLowerCase().includes(q);
        const matchesExampleJp = item.exampleJp.includes(q);
        const matchesExampleEn = item.exampleEn.toLowerCase().includes(q);
        const matchesNotes = item.notes.toLowerCase().includes(q);
        const matchesCategory = item.category?.toLowerCase().includes(q) || false;

        return (
          matchesPattern ||
          matchesReading ||
          matchesMeaning ||
          matchesStructure ||
          matchesExampleJp ||
          matchesExampleEn ||
          matchesNotes ||
          matchesCategory
        );
      }
      return true;
    });
  }, [selectedLevelFilter, selectedCategory, searchQuery, onlyBookmarked, bookmarkedIds]);

  // Copy formula helper
  const handleCopyFormula = (id: string, formula: string) => {
    navigator.clipboard.writeText(formula);
    setCopiedId(id);
    setTimeout(() => {
      setCopiedId((curr) => (curr === id ? null : curr));
    }, 2000);
  };

  // Bookmark toggle
  const toggleBookmark = (id: string) => {
    setBookmarkedIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  // Audio pronunciation helper
  const handlePronounce = async (id: string, text: string) => {
    setPlayingAudioId(id);
    await playJapaneseAudio(text, audioSpeed);
    setPlayingAudioId(null);
  };

  return (
    <div className="space-y-6">
      {/* Quick Lookup Bar & Header */}
      <div className="bg-white p-6 rounded-xl border border-stone-200 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-stone-500 font-medium">
              <span>Fuji Grammar Corpus</span>
              <span aria-hidden="true">·</span>
              <span>All Official N5–N1 Syntax Rules</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{grammarStudyList.length} Total Patterns</span>
            </div>
            <h2 className="text-xl font-bold text-stone-900 tracking-tight mt-1">
              Japanese Grammar Quick Reference
            </h2>
          </div>

          {/* Quick Search Input */}
          <div className="w-full md:w-80 relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Quick search pattern, formula, meaning..."
              className="w-full pl-9 pr-8 py-2 text-xs bg-stone-50 rounded-lg border border-stone-300 focus:outline-none focus:border-stone-600 focus:bg-white text-stone-900 placeholder:text-stone-400 font-sans transition-colors"
            />
            <span className="absolute left-3 top-2.5 text-stone-400 text-xs">🔍</span>
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-2 text-stone-400 hover:text-stone-700 text-xs cursor-pointer"
                title="Clear search"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {/* JLPT Level Filters (Single-line interactive buttons) */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-stone-100">
          <span className="text-xs font-semibold text-stone-500 mr-1">JLPT Level:</span>
          <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-lg border border-stone-200">
            {levels.map((lvl) => {
              const isSelected = selectedLevelFilter === lvl;
              return (
                <button
                  key={lvl}
                  onClick={() => {
                    setSelectedLevelFilter(lvl);
                    if (lvl !== 'ALL' && onSelectLevel) onSelectLevel(lvl);
                  }}
                  className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    isSelected
                      ? 'bg-stone-900 text-white shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {lvl === 'ALL' ? 'All N Levels' : lvl}
                </button>
              );
            })}
          </div>

          {/* Bookmark quick toggle */}
          <button
            onClick={() => setOnlyBookmarked((prev) => !prev)}
            className={`ml-auto px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer flex items-center gap-1.5 ${
              onlyBookmarked
                ? 'bg-amber-50 text-amber-900 border-amber-300 font-semibold'
                : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
            }`}
          >
            <span>★</span>
            <span>Saved ({Object.values(bookmarkedIds).filter(Boolean).length})</span>
          </button>
        </div>

        {/* Category Filters */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
          <button
            onClick={() => setSelectedCategory('ALL')}
            className={`px-3 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              selectedCategory === 'ALL'
                ? 'bg-stone-800 text-white font-medium'
                : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
            }`}
          >
            All Themes
          </button>
          {allCategories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                selectedCategory === cat
                  ? 'bg-indigo-900 text-white font-medium'
                  : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Results Header Status */}
      <div className="flex items-center justify-between text-xs text-stone-500 px-1">
        <div className="flex items-center gap-2">
          <span>Showing <strong className="text-stone-900 font-mono tabular-nums">{filteredGrammar.length}</strong> grammar pattern{filteredGrammar.length !== 1 ? 's' : ''}</span>
          {selectedLevelFilter !== 'ALL' && (
            <>
              <span aria-hidden="true">·</span>
              <span>Level: {selectedLevelFilter}</span>
            </>
          )}
          {selectedCategory !== 'ALL' && (
            <>
              <span aria-hidden="true">·</span>
              <span>Theme: {selectedCategory}</span>
            </>
          )}
        </div>

        {(searchQuery || selectedCategory !== 'ALL' || selectedLevelFilter !== 'ALL' || onlyBookmarked) && (
          <button
            onClick={() => {
              setSearchQuery('');
              setSelectedCategory('ALL');
              setSelectedLevelFilter('ALL');
              setOnlyBookmarked(false);
            }}
            className="text-stone-600 hover:text-stone-900 font-semibold cursor-pointer"
          >
            Reset Filters
          </button>
        )}
      </div>

      {/* Grammar Cards Grid */}
      {filteredGrammar.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl border border-stone-200 p-8 space-y-3 shadow-xs">
          <div className="text-3xl text-stone-300 font-serif">文</div>
          <h3 className="text-base font-bold text-stone-900">No matching grammar patterns found</h3>
          <p className="text-xs text-stone-500 max-w-md mx-auto leading-relaxed">
            Try adjusting your search keyword or switching to "All N Levels" to broaden your lookup.
          </p>
          <button
            onClick={() => {
              setSearchQuery('');
              setSelectedCategory('ALL');
              setSelectedLevelFilter('ALL');
              setOnlyBookmarked(false);
            }}
            className="mt-2 px-4 py-2 text-xs font-semibold text-white bg-indigo-900 hover:bg-indigo-800 rounded-lg cursor-pointer"
          >
            View All Patterns
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filteredGrammar.map((item) => {
            const isExpanded = expandedCardId === item.id;
            const isBookmarked = !!bookmarkedIds[item.id];
            const isCopied = copiedId === item.id;
            const isPlaying = playingAudioId === item.id;

            return (
              <div
                key={item.id}
                className="bg-white rounded-xl border border-stone-200 p-5 sm:p-6 shadow-xs hover:border-stone-300 transition-all flex flex-col justify-between space-y-4"
              >
                {/* Card Header: Level (unboxed text), Category, Bookmark Star */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-stone-500">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-red-600">JLPT {item.level}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-stone-600">{item.category || 'General Grammar'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-stone-400 text-[11px]">{item.reading}</span>
                    </div>

                    <button
                      onClick={() => toggleBookmark(item.id)}
                      className={`text-sm cursor-pointer transition-colors ${
                        isBookmarked ? 'text-amber-500' : 'text-stone-300 hover:text-stone-500'
                      }`}
                      title={isBookmarked ? 'Remove bookmark' : 'Bookmark pattern'}
                    >
                      ★
                    </button>
                  </div>

                  {/* Main Pattern Name & Meaning */}
                  <div>
                    <h3 className="text-xl font-bold text-stone-900 font-sans tracking-tight">
                      {item.pattern}
                    </h3>
                    <p className="text-sm font-semibold text-indigo-950 mt-0.5">
                      {item.meaning}
                    </p>
                  </div>

                  {/* Structure / Formula Box */}
                  <div className="bg-stone-50 p-3 rounded-lg border border-stone-200 text-xs font-mono text-stone-800 flex items-start justify-between gap-3">
                    <div className="leading-relaxed">
                      <span className="font-sans font-semibold text-stone-500">Formula: </span>
                      <span className="text-stone-900">{item.structure}</span>
                    </div>
                    <button
                      onClick={() => handleCopyFormula(item.id, item.structure)}
                      className="text-[11px] font-sans font-semibold text-stone-600 hover:text-stone-900 shrink-0 cursor-pointer pt-0.5"
                      title="Copy formula to clipboard"
                    >
                      {isCopied ? '✓ Copied' : 'Copy'}
                    </button>
                  </div>

                  {/* Authentic Example Sentence with Audio */}
                  <div className="bg-stone-50/70 p-3.5 rounded-lg border border-stone-200/60 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[11px] font-semibold text-stone-500">Example Context:</span>
                      <button
                        onClick={() => handlePronounce(item.id, item.exampleJp)}
                        disabled={isPlaying}
                        className="text-xs font-semibold text-indigo-900 hover:underline cursor-pointer flex items-center gap-1 disabled:opacity-50"
                      >
                        <span>🔊</span>
                        <span>{isPlaying ? 'Playing...' : 'Pronounce'}</span>
                      </button>
                    </div>

                    <div className="text-sm sm:text-base font-sans font-medium text-stone-900 leading-relaxed">
                      {item.exampleJp}
                    </div>
                    <div className="text-xs text-stone-600 leading-relaxed">
                      {item.exampleEn}
                    </div>
                  </div>

                  {/* Expandable Details: Formation Rules & Nuance */}
                  {isExpanded && (
                    <div className="pt-2 space-y-3 text-xs border-t border-stone-100 animate-in fade-in duration-200">
                      {item.formationRules && item.formationRules.length > 0 && (
                        <div>
                          <div className="font-semibold text-stone-700 mb-1">Detailed Connection Rules:</div>
                          <ul className="space-y-1 list-disc list-inside text-stone-600">
                            {item.formationRules.map((rule, rIdx) => (
                              <li key={rIdx} className="font-mono text-[11px]">{rule}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {item.nuance && (
                        <div className="bg-amber-50/60 p-2.5 rounded border border-amber-200/60 text-amber-950">
                          <span className="font-semibold">Sensei Nuance Note: </span>
                          <span>{item.nuance}</span>
                        </div>
                      )}

                      <div className="text-stone-500 italic">
                        <span className="font-semibold text-stone-600">Key Usage: </span>
                        {item.notes}
                      </div>
                    </div>
                  )}
                </div>

                {/* Card Footer Actions */}
                <div className="pt-2 border-t border-stone-100 flex items-center justify-between text-xs">
                  <button
                    onClick={() => setExpandedCardId((curr) => (curr === item.id ? null : item.id))}
                    className="text-indigo-900 hover:text-indigo-700 font-semibold cursor-pointer"
                  >
                    {isExpanded ? 'Hide Details ▲' : 'Connection Rules & Nuance ▼'}
                  </button>

                  <div className="flex items-center gap-2">
                    {onStartSRS && (
                      <button
                        onClick={onStartSRS}
                        className="px-2.5 py-1 text-[11px] font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded cursor-pointer"
                      >
                        Practice in SRS
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
