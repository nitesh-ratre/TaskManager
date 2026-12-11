import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchRemoteRoutines, syncRemoteRoutines } from '../services/taskApi.js';

const STORAGE_KEY = 'taskmanager_monthly_routines_v2';

// Seed initial habits (empty by default)
const INITIAL_HABITS = [];

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY_TINY = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const WEEKDAY_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const ALL_WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];
const WEEKDAY_DISPLAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Mon -> Sun

const SCHEDULE_PRESETS = [
  { id: 'everyday', label: 'Every day', days: [0, 1, 2, 3, 4, 5, 6] },
  { id: 'weekdays', label: 'Weekdays', days: [1, 2, 3, 4, 5] },
  { id: 'weekends', label: 'Weekends', days: [0, 6] },
];

const ACCENT_COLORS = [
  { value: '#2563eb', label: 'Cobalt' },
  { value: '#059669', label: 'Emerald' },
  { value: '#d97706', label: 'Amber' },
  { value: '#8b5cf6', label: 'Violet' },
];

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const PAST_DAYS_COUNT = 2; // 2 days before today
const FUTURE_DAYS_COUNT = 5; // 5 future days in advance

function normalizeScheduledDays(days) {
  if (!Array.isArray(days) || days.length === 0) return [...ALL_WEEKDAYS];
  const unique = Array.from(
    new Set(
      days
        .map((d) => Number(d))
        .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    )
  ).sort((a, b) => a - b);
  return unique.length > 0 ? unique : [...ALL_WEEKDAYS];
}

function normalizeHabitList(list) {
  if (!Array.isArray(list)) return [];
  return list.filter(Boolean).map((h) => ({
    ...h,
    scheduledDays: normalizeScheduledDays(h.scheduledDays),
  }));
}

function isSameDaySet(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  const setB = new Set(b);
  return a.every((d) => setB.has(d));
}

function isHabitScheduledOnWeekday(habit, dayOfWeek) {
  return normalizeScheduledDays(habit?.scheduledDays).includes(dayOfWeek);
}

function isHabitScheduledOnDay(habit, dayInfo) {
  return isHabitScheduledOnWeekday(habit, dayInfo.dayOfWeek);
}

function getOrderedDays(days) {
  const set = new Set(days || []);
  return WEEKDAY_DISPLAY_ORDER.filter((d) => set.has(d));
}

function formatScheduleBadge(days) {
  const normalized = normalizeScheduledDays(days);
  if (normalized.length === 7) return null;
  if (isSameDaySet(normalized, [1, 2, 3, 4, 5])) return 'Mon–Fri';
  if (isSameDaySet(normalized, [0, 6])) return 'Sat, Sun';
  const ordered = getOrderedDays(normalized);
  if (ordered.length === 1) return `${WEEKDAY_SHORT[ordered[0]]} only`;
  return ordered.map((d) => WEEKDAY_SHORT[d]).join(', ');
}

function formatScheduleSummary(days) {
  if (!Array.isArray(days) || days.length === 0) {
    return 'Select at least one day of the week';
  }
  const ordered = getOrderedDays(days);
  if (ordered.length === 7) return 'Repeats every day (Mon–Sun)';
  if (isSameDaySet(ordered, [1, 2, 3, 4, 5])) return 'Weekdays only (Mon–Fri)';
  if (isSameDaySet(ordered, [0, 6])) return 'Weekends only (Sat & Sun)';
  if (ordered.length === 1) return `Only on ${WEEKDAY_FULL[ordered[0]]}s`;
  return `Visible on ${ordered.map((d) => WEEKDAY_SHORT[d]).join(', ')}`;
}

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date, offset) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset);
}

function toIsoDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatFullDate(date) {
  return `${WEEKDAY_SHORT[date.getDay()]}, ${date.getDate()} ${MONTH_SHORT[date.getMonth()]} ${date.getFullYear()}`;
}

function formatShortRange(firstDate, lastDate) {
  if (!firstDate || !lastDate) return '';
  const sameMonth =
    firstDate.getMonth() === lastDate.getMonth() &&
    firstDate.getFullYear() === lastDate.getFullYear();
  if (sameMonth) {
    return `${firstDate.getDate()}–${lastDate.getDate()} ${MONTH_SHORT[firstDate.getMonth()]} ${firstDate.getFullYear()}`;
  }
  return `${firstDate.getDate()} ${MONTH_SHORT[firstDate.getMonth()]} – ${lastDate.getDate()} ${MONTH_SHORT[lastDate.getMonth()]} ${lastDate.getFullYear()}`;
}

function buildDayInfo(date, todayDate) {
  const isoKey = toIsoDateKey(date);
  const todayIso = toIsoDateKey(todayDate);
  const dayOfWeek = date.getDay();
  const diffDays = Math.round((startOfDay(date) - startOfDay(todayDate)) / 86400000);

  let relativeLabel = '';
  if (diffDays === 0) relativeLabel = 'TODAY';
  else if (diffDays === -1) relativeLabel = 'Yesterday';
  else if (diffDays === 1) relativeLabel = 'Tomorrow';
  else if (diffDays < 0) relativeLabel = `${Math.abs(diffDays)}d ago`;
  else relativeLabel = `+${diffDays}d`;

  return {
    date,
    isoKey,
    day: date.getDate(),
    dayOfWeek,
    month: date.getMonth(),
    year: date.getFullYear(),
    monthShort: MONTH_SHORT[date.getMonth()],
    weekdayShort: WEEKDAY_SHORT[dayOfWeek],
    weekdayTiny: WEEKDAY_TINY[dayOfWeek],
    isWeekend: dayOfWeek === 0 || dayOfWeek === 6,
    isToday: isoKey === todayIso,
    isPast: diffDays < 0,
    isFuture: diffDays > 0,
    diffDays,
    relativeLabel,
  };
}

function getHabitDayState(habit, dayInfo, todayDate) {
  if (!habit?.days) return undefined;
  if (habit.days[dayInfo.isoKey] !== undefined) {
    return habit.days[dayInfo.isoKey];
  }
  // Backward compatibility for legacy numeric day keys within the current month
  if (
    dayInfo.year === todayDate.getFullYear() &&
    dayInfo.month === todayDate.getMonth() &&
    habit.days[dayInfo.day] !== undefined
  ) {
    return habit.days[dayInfo.day];
  }
  return undefined;
}

export function MonthlyRoutineChecklist({ onNavigate }) {
  // Real local system date (normalized to start of day)
  const todayDate = useMemo(() => startOfDay(new Date()), []);
  const todayInfo = useMemo(() => buildDayInfo(todayDate, todayDate), [todayDate]);

  const [habits, setHabits] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return normalizeHabitList(parsed);
      }
    } catch {
      // ignore
    }
    return INITIAL_HABITS;
  });

  const [activeCategory, setActiveCategory] = useState('all');
  // Schedule day filter: 'all' | 'today' | 0..6 (weekday index)
  const [dayFilter, setDayFilter] = useState('all');
  // Default to 'focus': 2 days before + TODAY (high priority) + 5 future days
  const [viewMode, setViewMode] = useState('focus'); // 'focus' | 'month'
  const [focusDayOffset, setFocusDayOffset] = useState(0); // 0 = anchored on Today
  const [monthOffset, setMonthOffset] = useState(0); // 0 = current month

  // Pick & Drop reordering state (matches Task Management pick-and-drop)
  const [draggedHabitId, setDraggedHabitId] = useState(null);
  const draggedHabitIdRef = useRef(null);
  const [dropTarget, setDropTarget] = useState(null); // { habitId, position: 'before' | 'after' }
  const [recentlyMovedId, setRecentlyMovedId] = useState(null);
  const moveHighlightTimerRef = useRef(null);

  // Subtle inline toast for schedule/reorder feedback
  const [routineNotice, setRoutineNotice] = useState('');
  const noticeTimerRef = useRef(null);

  // Modal states
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState(null);
  const [habitToDelete, setHabitToDelete] = useState(null);
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [habitForm, setHabitForm] = useState({
    name: '',
    target: '',
    category: 'morning',
    dotColor: '#2563eb',
    scheduledDays: [...ALL_WEEKDAYS],
  });

  const hasLoadedRemoteRef = useRef(false);

  function showNotice(message) {
    setRoutineNotice(message);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => {
      setRoutineNotice('');
    }, 3000);
  }

  function pulseMovedHabit(habitId) {
    setRecentlyMovedId(habitId);
    if (moveHighlightTimerRef.current) clearTimeout(moveHighlightTimerRef.current);
    moveHighlightTimerRef.current = setTimeout(() => {
      setRecentlyMovedId((curr) => (curr === habitId ? null : curr));
    }, 850);
  }

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
      if (moveHighlightTimerRef.current) clearTimeout(moveHighlightTimerRef.current);
    };
  }, []);

  // Close open modals on Escape
  useEffect(() => {
    if (!isAddModalOpen && !habitToDelete && !isResetModalOpen) return;
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        setIsAddModalOpen(false);
        setHabitToDelete(null);
        setIsResetModalOpen(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAddModalOpen, habitToDelete, isResetModalOpen]);

  // Pull from PostgreSQL backend if available
  useEffect(() => {
    let cancelled = false;
    fetchRemoteRoutines().then((remote) => {
      if (cancelled) return;
      hasLoadedRemoteRef.current = true;
      if (remote && Array.isArray(remote) && remote.length > 0) {
        setHabits(normalizeHabitList(remote));
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Sync to local storage & PostgreSQL backend
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(habits));
    } catch {
      // ignore
    }
    if (hasLoadedRemoteRef.current) {
      syncRemoteRoutines(habits);
    }
  }, [habits]);

  // Viewed month for Full Month mode
  const viewedMonthDate = useMemo(
    () => new Date(todayDate.getFullYear(), todayDate.getMonth() + monthOffset, 1),
    [todayDate, monthOffset]
  );
  const viewedMonthLabel = `${MONTH_LONG[viewedMonthDate.getMonth()]} ${viewedMonthDate.getFullYear()}`;
  const daysInCurrentMonth = new Date(todayDate.getFullYear(), todayDate.getMonth() + 1, 0).getDate();
  const currentDayOfMonth = todayDate.getDate();

  // 8-day Focused Window: 2 days before anchor, anchor day (Today when offset=0), 5 days ahead
  const focusDays = useMemo(() => {
    const anchor = addDays(todayDate, focusDayOffset);
    const list = [];
    for (let offset = -PAST_DAYS_COUNT; offset <= FUTURE_DAYS_COUNT; offset++) {
      list.push(buildDayInfo(addDays(anchor, offset), todayDate));
    }
    return list;
  }, [todayDate, focusDayOffset]);

  // Full month days (only used if user explicitly switches to Full Month)
  const monthDays = useMemo(() => {
    const year = viewedMonthDate.getFullYear();
    const month = viewedMonthDate.getMonth();
    const total = new Date(year, month + 1, 0).getDate();
    const list = [];
    for (let d = 1; d <= total; d++) {
      list.push(buildDayInfo(new Date(year, month, d), todayDate));
    }
    return list;
  }, [viewedMonthDate, todayDate]);

  const displayedDays = viewMode === 'focus' ? focusDays : monthDays;
  const focusRangeLabel = formatShortRange(focusDays[0]?.date, focusDays[focusDays.length - 1]?.date);

  const selectedWeekdayFilter = useMemo(() => {
    if (dayFilter === 'today') return todayInfo.dayOfWeek;
    if (typeof dayFilter === 'number') return dayFilter;
    return null;
  }, [dayFilter, todayInfo.dayOfWeek]);

  // Habits filtered by active category first (used for day filter counts)
  const categoryFilteredHabits = useMemo(() => {
    if (activeCategory === 'all') return habits;
    return habits.filter((h) => h.categories?.includes(activeCategory));
  }, [habits, activeCategory]);

  // Final filtered habits (category + weekday schedule filter)
  const filteredHabits = useMemo(() => {
    if (selectedWeekdayFilter === null) return categoryFilteredHabits;
    return categoryFilteredHabits.filter((h) => isHabitScheduledOnWeekday(h, selectedWeekdayFilter));
  }, [categoryFilteredHabits, selectedWeekdayFilter]);

  // Counts for category filter pills
  const counts = useMemo(() => {
    let morning = 0;
    let mind = 0;
    let body = 0;
    for (const h of habits) {
      if (h.categories?.includes('morning')) morning++;
      if (h.categories?.includes('mind')) mind++;
      if (h.categories?.includes('body')) body++;
    }
    return {
      all: habits.length,
      morning,
      mind,
      body,
    };
  }, [habits]);

  // Counts per weekday (for the day schedule filter pills)
  const dayCounts = useMemo(() => {
    const byDay = [0, 0, 0, 0, 0, 0, 0];
    for (const h of categoryFilteredHabits) {
      const days = normalizeScheduledDays(h.scheduledDays);
      for (const d of days) {
        byDay[d] += 1;
      }
    }
    return {
      all: categoryFilteredHabits.length,
      today: byDay[todayInfo.dayOfWeek],
      byDay,
    };
  }, [categoryFilteredHabits, todayInfo.dayOfWeek]);

  // Today's completion stats (only counts routines scheduled for today)
  const todayStats = useMemo(() => {
    const dueToday = filteredHabits.filter((h) => isHabitScheduledOnDay(h, todayInfo));
    const total = dueToday.length;
    let done = 0;
    let rest = 0;
    for (const h of dueToday) {
      const state = getHabitDayState(h, todayInfo, todayDate);
      if (state === 'done') done++;
      else if (state === 'rest') rest++;
    }
    const percent = total > 0 ? Math.round((done / total) * 100) : 0;
    return { total, done, rest, remaining: Math.max(0, total - done - rest), percent };
  }, [filteredHabits, todayInfo, todayDate]);

  // Metrics calculations (Today priority + recent window & month-to-date, honoring each routine's scheduled weekdays)
  const metrics = useMemo(() => {
    const habitsCount = habits.length;
    let totalDoneAll = 0;
    let totalPossibleChecks = 0;
    let todayDoneAll = 0;
    let todayScheduledAll = 0;
    let maxScore = -1;
    let maxCompleted = -1;
    let pillarHabit = null;

    // Evaluate month-to-date up through today
    const mtdDays = [];
    for (let d = 1; d <= currentDayOfMonth; d++) {
      mtdDays.push(buildDayInfo(new Date(todayDate.getFullYear(), todayDate.getMonth(), d), todayDate));
    }

    for (const h of habits) {
      if (isHabitScheduledOnDay(h, todayInfo)) {
        todayScheduledAll++;
        if (getHabitDayState(h, todayInfo, todayDate) === 'done') {
          todayDoneAll++;
        }
      }

      let habitDoneCount = 0;
      let habitScheduledCount = 0;
      for (const dayInfo of mtdDays) {
        const scheduled = isHabitScheduledOnDay(h, dayInfo);
        if (scheduled) {
          habitScheduledCount++;
        }
        if (getHabitDayState(h, dayInfo, todayDate) === 'done') {
          habitDoneCount++;
        }
      }
      totalDoneAll += habitDoneCount;
      totalPossibleChecks += habitScheduledCount;

      const habitPercent =
        habitScheduledCount > 0 ? Math.round((habitDoneCount / habitScheduledCount) * 100) : 0;
      if (
        habitDoneCount > maxCompleted ||
        (habitDoneCount === maxCompleted && habitPercent > maxScore)
      ) {
        maxCompleted = habitDoneCount;
        maxScore = habitPercent;
        pillarHabit = {
          name: h.name.replace(/^\d+\.\s*/, ''),
          completed: habitDoneCount,
          scheduled: habitScheduledCount,
          percent: habitPercent,
        };
      }
    }

    // Calculate real active streak (consecutive days ending at today or yesterday with >=1 habit completed)
    let streak = 0;
    if (habitsCount > 0) {
      for (let back = 0; back < 60; back++) {
        const dInfo = buildDayInfo(addDays(todayDate, -back), todayDate);
        const anyDone = habits.some((h) => getHabitDayState(h, dInfo, todayDate) === 'done');
        if (anyDone) {
          streak++;
        } else if (back === 0) {
          // Today hasn't been checked yet; check if yesterday had a streak going
          continue;
        } else {
          break;
        }
      }
    }

    const consistencyPercent =
      totalPossibleChecks > 0
        ? ((totalDoneAll / totalPossibleChecks) * 100).toFixed(1)
        : '0.0';

    const todayPercent =
      todayScheduledAll > 0 ? Math.round((todayDoneAll / todayScheduledAll) * 100) : 0;

    return {
      todayDone: todayDoneAll,
      todayTotal: todayScheduledAll,
      todayPercent,
      consistency: consistencyPercent,
      streak,
      pillar: pillarHabit || { name: 'None yet', completed: 0, scheduled: currentDayOfMonth, percent: 0 },
    };
  }, [habits, todayDate, todayInfo, currentDayOfMonth]);

  // Toggle cell state: empty -> done -> rest -> empty
  function handleCellToggle(habitId, dayInfo) {
    setHabits((prev) =>
      prev.map((h) => {
        if (h.id !== habitId) return h;
        const current = getHabitDayState(h, dayInfo, todayDate);
        let nextState = 'done';
        if (current === 'done') {
          nextState = 'rest';
        } else if (current === 'rest') {
          nextState = undefined;
        } else {
          nextState = 'done';
        }

        const nextDays = { ...(h.days || {}) };
        // Clean legacy numeric key for current month if present
        if (
          dayInfo.year === todayDate.getFullYear() &&
          dayInfo.month === todayDate.getMonth() &&
          Object.prototype.hasOwnProperty.call(nextDays, dayInfo.day)
        ) {
          delete nextDays[dayInfo.day];
        }

        if (nextState) {
          nextDays[dayInfo.isoKey] = nextState;
        } else {
          delete nextDays[dayInfo.isoKey];
        }

        return { ...h, days: nextDays };
      })
    );
  }

  // Pick & Drop reordering (mirrors Task Management TodosCardsView)
  function clearDragState() {
    draggedHabitIdRef.current = null;
    setDraggedHabitId(null);
    setDropTarget(null);
  }

  function reorderHabits(sourceId, targetId, position = 'before') {
    if (!sourceId || !targetId || sourceId === targetId) return;
    setHabits((prev) => {
      const sourceIdx = prev.findIndex((h) => h.id === sourceId);
      if (sourceIdx === -1) return prev;
      const moving = prev[sourceIdx];
      const without = prev.filter((h) => h.id !== sourceId);
      const targetIdx = without.findIndex((h) => h.id === targetId);
      if (targetIdx === -1) return prev;
      const insertIdx = position === 'after' ? targetIdx + 1 : targetIdx;
      const next = [...without];
      next.splice(insertIdx, 0, moving);
      return next;
    });
    pulseMovedHabit(sourceId);
  }

  function handleHabitDragStart(e, habitId) {
    if (e.target?.closest?.('input, textarea, select')) {
      e.preventDefault();
      return;
    }
    draggedHabitIdRef.current = habitId;
    setDraggedHabitId(habitId);
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', habitId);
    }
  }

  function handleHabitDragOver(e, targetHabitId) {
    const activeDragId = draggedHabitIdRef.current || draggedHabitId;
    if (!activeDragId) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    if (activeDragId === targetHabitId) {
      if (dropTarget) setDropTarget(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const position = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
    if (!dropTarget || dropTarget.habitId !== targetHabitId || dropTarget.position !== position) {
      setDropTarget({ habitId: targetHabitId, position });
    }
  }

  function handleHabitDrop(e, targetHabitId) {
    e.preventDefault();
    const sourceId =
      draggedHabitIdRef.current || draggedHabitId || e.dataTransfer?.getData('text/plain');
    const rect = e.currentTarget.getBoundingClientRect();
    const position = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
    clearDragState();
    if (!sourceId || sourceId === targetHabitId) return;
    reorderHabits(sourceId, targetHabitId, position);
  }

  function handleHabitDragEnd() {
    clearDragState();
  }

  function handleHandleKeyDown(e, habitId) {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const idx = filteredHabits.findIndex((h) => h.id === habitId);
    if (idx === -1) return;
    if (e.key === 'ArrowUp' && idx > 0) {
      reorderHabits(habitId, filteredHabits[idx - 1].id, 'before');
    } else if (e.key === 'ArrowDown' && idx < filteredHabits.length - 1) {
      reorderHabits(habitId, filteredHabits[idx + 1].id, 'after');
    }
  }

  // Toggle a single weekday in the Add/Edit routine modal
  function handleToggleFormWeekday(dayIndex) {
    setHabitForm((prev) => {
      const current = Array.isArray(prev.scheduledDays) ? prev.scheduledDays : [];
      const exists = current.includes(dayIndex);
      const next = exists
        ? current.filter((d) => d !== dayIndex)
        : [...current, dayIndex].sort((a, b) => a - b);
      return { ...prev, scheduledDays: next };
    });
  }

  function handleSelectSchedulePreset(presetDays) {
    setHabitForm((prev) => ({ ...prev, scheduledDays: [...presetDays] }));
  }

  // Add routine
  function handleOpenAddModal(initialDays = null) {
    const presetDays =
      Array.isArray(initialDays) && initialDays.length > 0
        ? normalizeScheduledDays(initialDays)
        : [...ALL_WEEKDAYS];
    setHabitForm({
      name: '',
      target: 'Daily practice',
      category: 'morning',
      dotColor: '#2563eb',
      scheduledDays: presetDays,
    });
    setEditingHabit(null);
    setIsAddModalOpen(true);
  }

  // Edit routine
  function handleOpenEditModal(habit) {
    setEditingHabit(habit);
    setHabitForm({
      name: habit.name,
      target: habit.target || 'Daily practice',
      category: habit.categories?.[0] || 'morning',
      dotColor: habit.dotColor || '#2563eb',
      scheduledDays: normalizeScheduledDays(habit.scheduledDays),
    });
    setIsAddModalOpen(true);
  }

  // Save routine (Add or Edit)
  function handleSaveHabit(e) {
    e.preventDefault();
    const trimmedName = habitForm.name.trim();
    if (!trimmedName) return;
    if (!Array.isArray(habitForm.scheduledDays) || habitForm.scheduledDays.length === 0) {
      return;
    }

    const cleanedDays = normalizeScheduledDays(habitForm.scheduledDays);
    const defaultTarget =
      cleanedDays.length === 7 ? 'Daily practice' : formatScheduleSummary(cleanedDays);

    if (editingHabit) {
      setHabits((prev) =>
        prev.map((h) =>
          h.id === editingHabit.id
            ? {
                ...h,
                name: trimmedName,
                target: habitForm.target.trim() || defaultTarget,
                categories: [habitForm.category],
                dotColor: habitForm.dotColor,
                scheduledDays: cleanedDays,
              }
            : h
        )
      );
      if (selectedWeekdayFilter !== null && !cleanedDays.includes(selectedWeekdayFilter)) {
        setDayFilter('all');
        showNotice(`Updated "${trimmedName}" (${formatScheduleBadge(cleanedDays) || 'Every day'}) — showing All Days`);
      } else {
        showNotice(`Updated "${trimmedName}"`);
      }
    } else {
      const newHabit = {
        id: `habit-${Date.now()}`,
        name: trimmedName,
        target: habitForm.target.trim() || defaultTarget,
        categories: [habitForm.category],
        dotColor: habitForm.dotColor,
        scheduledDays: cleanedDays,
        days: {},
      };
      setHabits((prev) => [...prev, newHabit]);
      if (selectedWeekdayFilter !== null && !cleanedDays.includes(selectedWeekdayFilter)) {
        setDayFilter('all');
        showNotice(`Added "${trimmedName}" for ${formatScheduleBadge(cleanedDays) || 'Every day'} — showing All Days`);
      } else {
        showNotice(
          cleanedDays.length < 7
            ? `Added "${trimmedName}" (${formatScheduleBadge(cleanedDays)})`
            : `Added "${trimmedName}"`
        );
      }
    }

    setIsAddModalOpen(false);
  }

  // Delete routine confirmation
  function handleRequestDeleteHabit(habit) {
    setHabitToDelete(habit);
  }

  function handleConfirmDeleteHabit() {
    if (!habitToDelete) return;
    setHabits((prev) => prev.filter((h) => h.id !== habitToDelete.id));
    setHabitToDelete(null);
  }

  // Reset routines
  function handleRequestResetDefaults() {
    setIsResetModalOpen(true);
  }

  function handleConfirmResetDefaults() {
    setHabits(INITIAL_HABITS);
    setIsResetModalOpen(false);
  }

  return (
    <main className="routine-page" aria-label="Daily Routine & Habit Tracker">
      {/* 1. Breadcrumb & Live Today Badge */}
      <div className="routine-top-row">
        <nav aria-label="Breadcrumb" className="routine-breadcrumbs">
          <a
            href="#/home"
            onClick={(e) => {
              e.preventDefault();
              if (onNavigate) {
                onNavigate('home');
              } else {
                window.location.hash = '#/home';
              }
            }}
          >
            Home
          </a>
          <span className="material-symbols-outlined" style={{ fontSize: 14, color: 'var(--outline-variant)' }}>
            chevron_right
          </span>
          <span style={{ color: 'var(--on-surface-variant)' }}>Routines &amp; Habits</span>
          <span className="material-symbols-outlined" style={{ fontSize: 14, color: 'var(--outline-variant)' }}>
            chevron_right
          </span>
          <span style={{ fontWeight: 600, color: 'var(--on-surface)' }}>
            {viewMode === 'focus' ? focusRangeLabel : viewedMonthLabel}
          </span>
        </nav>

        <div className="routine-live-badge">
          <span className="routine-live-dot" />
          Today • {formatFullDate(todayDate)}
        </div>
      </div>

      {/* 2. Editorial Header Card & Controls */}
      <section className="routine-header-card" aria-label="Routine Overview Header">
        <div className="routine-header-left">
          <div className="routine-header-category">
            <span className="material-symbols-outlined" style={{ fontSize: 18, color: 'var(--secondary)' }}>
              wb_sunny
            </span>
            Today-First Focus Window • 2 Days Back &amp; 5 Days Ahead
          </div>
          <h1 className="routine-headline">Daily Routine &amp; Habit Tracker</h1>
          <p className="routine-subtitle">
            Stay locked in on today&apos;s routines first, review the last 2 days at a glance, and plan up to 5 days ahead without full-month clutter.
          </p>
        </div>

        {/* Controls: Date window navigator, View switcher, Print, Add Routine */}
        <div className="routine-controls-row">
          {viewMode === 'focus' ? (
            <div className="routine-month-selector" aria-label="Date window navigator">
              <button
                type="button"
                className="routine-nav-arrow"
                onClick={() => setFocusDayOffset((o) => o - 1)}
                title="Shift 1 day earlier"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                  chevron_left
                </span>
              </button>
              <span className="routine-month-title">{focusRangeLabel}</span>
              <button
                type="button"
                className="routine-nav-arrow"
                onClick={() => setFocusDayOffset((o) => o + 1)}
                title="Shift 1 day forward"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                  chevron_right
                </span>
              </button>
              {focusDayOffset !== 0 && (
                <button
                  type="button"
                  className="routine-today-jump-btn"
                  onClick={() => setFocusDayOffset(0)}
                  title="Jump back to Today"
                >
                  Today
                </button>
              )}
            </div>
          ) : (
            <div className="routine-month-selector" aria-label="Month navigator">
              <button
                type="button"
                className="routine-nav-arrow"
                onClick={() => setMonthOffset((m) => m - 1)}
                title="Previous Month"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                  chevron_left
                </span>
              </button>
              <span className="routine-month-title">{viewedMonthLabel}</span>
              <button
                type="button"
                className="routine-nav-arrow"
                onClick={() => setMonthOffset((m) => m + 1)}
                title="Next Month"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                  chevron_right
                </span>
              </button>
              {monthOffset !== 0 && (
                <button
                  type="button"
                  className="routine-today-jump-btn"
                  onClick={() => setMonthOffset(0)}
                  title="Current Month"
                >
                  This Month
                </button>
              )}
            </div>
          )}

          {/* View Switcher: Focused 8-Day Window (Default) vs Full Month */}
          <div className="routine-view-toggle" role="group" aria-label="View layout switch">
            <button
              type="button"
              className={`routine-view-btn ${viewMode === 'focus' ? 'active' : ''}`}
              onClick={() => setViewMode('focus')}
            >
              Today Focus (8 Days)
            </button>
            <button
              type="button"
              className={`routine-view-btn ${viewMode === 'month' ? 'active' : ''}`}
              onClick={() => setViewMode('month')}
            >
              Full Month
            </button>
          </div>

          {/* Print Checklist Action */}
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => window.print()}
            title="Print Routine Checklist"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 17 }}>
              print
            </span>
            <span>Print</span>
          </button>

          {/* Add Routine Modal Trigger */}
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => handleOpenAddModal()}
            id="addHabitBtn"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
              add
            </span>
            <span>Add Routine</span>
          </button>
        </div>
      </section>

      {/* 3. Metrics Strip (4 cards — Today's Progress First!) */}
      <section className="routine-metrics-grid" aria-label="Routine Consistency Metrics">
        {/* Card 1: Today's Priority Progress */}
        <div className="routine-metric-card routine-metric-today">
          <div>
            <span className="routine-metric-label" style={{ color: 'var(--primary)' }}>
              Today&apos;s Priority ({todayInfo.day} {todayInfo.monthShort})
            </span>
            <div className="routine-metric-value" style={{ color: 'var(--primary)' }}>
              {metrics.todayDone} / {metrics.todayTotal} Done
            </div>
            <div className="routine-metric-sub" style={{ color: 'var(--primary)', fontWeight: 500 }}>
              {habits.length === 0
                ? 'Add a routine to start today'
                : metrics.todayTotal === 0
                ? `No routines scheduled for ${WEEKDAY_FULL[todayInfo.dayOfWeek]}`
                : `${metrics.todayPercent}% complete today`}
            </div>
          </div>
          <div className="routine-metric-icon" style={{ background: 'var(--primary)', color: '#ffffff' }}>
            <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
              today
            </span>
          </div>
        </div>

        {/* Card 2: Month-to-Date Consistency */}
        <div className="routine-metric-card">
          <div>
            <span className="routine-metric-label">{MONTH_SHORT[todayDate.getMonth()]} Consistency</span>
            <div className="routine-metric-value" style={{ color: 'var(--on-surface)' }}>
              {metrics.consistency}%
            </div>
            <div className="routine-metric-sub">
              Day {currentDayOfMonth} of {daysInCurrentMonth} elapsed
            </div>
          </div>
          <div className="routine-metric-icon" style={{ background: 'var(--primary-fixed)', color: 'var(--on-primary-fixed)' }}>
            <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
              donut_large
            </span>
          </div>
        </div>

        {/* Card 3: Active Streak */}
        <div className="routine-metric-card">
          <div>
            <span className="routine-metric-label">Active Streak</span>
            <div className="routine-metric-value" style={{ color: 'var(--secondary)' }}>
              {metrics.streak} {metrics.streak === 1 ? 'Day' : 'Days'}
            </div>
            <div className="routine-metric-sub">
              {metrics.streak > 0 ? 'Consecutive active days' : 'Check off today to start'}
            </div>
          </div>
          <div className="routine-metric-icon" style={{ background: 'var(--secondary-fixed)', color: 'var(--secondary)' }}>
            <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
              local_fire_department
            </span>
          </div>
        </div>

        {/* Card 4: Pillar Habit */}
        <div className="routine-metric-card">
          <div style={{ minWidth: 0 }}>
            <span className="routine-metric-label">Pillar Habit</span>
            <div
              className="routine-metric-value"
              style={{ fontSize: '1.2rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
            >
              {metrics.pillar.name}
            </div>
            <div className="routine-metric-sub" style={{ color: 'var(--primary)', fontWeight: 500 }}>
              {metrics.pillar.completed} / {metrics.pillar.scheduled} scheduled days ({metrics.pillar.percent}%)
            </div>
          </div>
          <div className="routine-metric-icon" style={{ background: 'var(--primary-fixed)', color: 'var(--primary)' }}>
            <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
              water_drop
            </span>
          </div>
        </div>
      </section>

      {/* 4. Filter Pills, Weekday Schedule Filter & Legend Bar */}
      <section className="routine-filter-bar" aria-label="Filters and Legend">
        <div className="routine-filter-top-row">
          <div className="routine-filter-group" role="tablist" aria-label="Filter by category">
            <button
              type="button"
              className={`routine-filter-btn ${activeCategory === 'all' ? 'active' : ''}`}
              onClick={() => setActiveCategory('all')}
            >
              All Habits ({counts.all})
            </button>
            <button
              type="button"
              className={`routine-filter-btn ${activeCategory === 'morning' ? 'active' : ''}`}
              onClick={() => setActiveCategory('morning')}
            >
              Morning Routine ({counts.morning})
            </button>
            <button
              type="button"
              className={`routine-filter-btn ${activeCategory === 'mind' ? 'active' : ''}`}
              onClick={() => setActiveCategory('mind')}
            >
              Mind &amp; Focus ({counts.mind})
            </button>
            <button
              type="button"
              className={`routine-filter-btn ${activeCategory === 'body' ? 'active' : ''}`}
              onClick={() => setActiveCategory('body')}
            >
              Physical Health ({counts.body})
            </button>
          </div>

          <div className="routine-legend-group">
            <div className="routine-legend-item">
              <span className="routine-legend-swatch done">
                <span className="material-symbols-outlined" style={{ fontSize: 12 }}>
                  check
                </span>
              </span>
              <span>Completed</span>
            </div>

            <div className="routine-legend-item">
              <span className="routine-legend-swatch rest">–</span>
              <span>Rest Day</span>
            </div>

            <div className="routine-legend-item">
              <span className="routine-legend-swatch offday">·</span>
              <span>Off-day</span>
            </div>

            <div className="routine-legend-item">
              <span className="routine-legend-today-chip">
                {todayInfo.day} {todayInfo.monthShort}
              </span>
              <span>Today</span>
            </div>

            {habits.length > 0 && (
              <button
                type="button"
                className="routine-clear-all-btn"
                onClick={handleRequestResetDefaults}
                title="Clear all routines"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 14 }}>
                  restart_alt
                </span>
                Clear All
              </button>
            )}
          </div>
        </div>

        {/* Weekday Schedule Filter Strip */}
        <div className="routine-day-filter-row" role="group" aria-label="Filter routines by day of week">
          <span className="routine-day-filter-label">
            <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
              calendar_month
            </span>
            Schedule view
          </span>

          <div className="routine-day-filter-pills">
            <button
              type="button"
              className={`routine-day-pill ${dayFilter === 'all' ? 'active' : ''}`}
              aria-pressed={dayFilter === 'all'}
              onClick={() => setDayFilter('all')}
            >
              All Days
              <span className="routine-day-pill-count">{dayCounts.all}</span>
            </button>

            <button
              type="button"
              className={`routine-day-pill today-pill ${dayFilter === 'today' ? 'active' : ''}`}
              aria-pressed={dayFilter === 'today'}
              onClick={() => setDayFilter('today')}
            >
              <span className="routine-day-pill-dot" />
              Today ({todayInfo.weekdayShort})
              <span className="routine-day-pill-count">{dayCounts.today}</span>
            </button>

            <span className="routine-day-filter-divider" aria-hidden="true" />

            {WEEKDAY_DISPLAY_ORDER.map((dayIdx) => {
              const isWeekend = dayIdx === 0 || dayIdx === 6;
              const isSelected = dayFilter === dayIdx;
              const isTodayWeekday = dayIdx === todayInfo.dayOfWeek;
              return (
                <button
                  key={dayIdx}
                  type="button"
                  className={`routine-day-pill weekday-pill ${isWeekend ? 'weekend' : ''} ${
                    isTodayWeekday ? 'is-today-weekday' : ''
                  } ${isSelected ? 'active' : ''}`}
                  aria-pressed={isSelected}
                  onClick={() => setDayFilter(isSelected ? 'all' : dayIdx)}
                  title={`Show routines scheduled for ${WEEKDAY_FULL[dayIdx]} (${dayCounts.byDay[dayIdx]})`}
                >
                  {WEEKDAY_SHORT[dayIdx]}
                  <span className="routine-day-pill-count">{dayCounts.byDay[dayIdx]}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. Main Habit Checklist Table Card */}
      <section className="routine-table-card" aria-label="Routine Matrix Table">
        {viewMode === 'focus' && (
          <div className="routine-focus-strip">
            <div className="routine-focus-strip-left">
              <span className="routine-focus-chip past">
                <span className="material-symbols-outlined" style={{ fontSize: 14 }}>history</span>
                2 Past Days
              </span>
              <span className="routine-focus-chip today">
                <span className="material-symbols-outlined" style={{ fontSize: 14 }}>star</span>
                Today: {todayInfo.day} {todayInfo.monthShort} ({todayStats.done}/{todayStats.total} done)
              </span>
              <span className="routine-focus-chip future">
                <span className="material-symbols-outlined" style={{ fontSize: 14 }}>upcoming</span>
                5 Days Ahead
              </span>
            </div>
            <span className="routine-focus-hint">
              Drag handle to reorder · Click active box: Done → Rest → Empty
            </span>
          </div>
        )}

        <div className="routine-table-scroll">
          <table className={`routine-table ${viewMode === 'focus' ? 'routine-table-focus' : 'routine-table-month'}`}>
            <thead>
              <tr>
                {/* Sticky Left Header: Habit Title */}
                <th className="routine-th-habit" scope="col">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span>Habit / Routine</span>
                    <span style={{ color: 'var(--on-surface-variant)', fontWeight: 400, textTransform: 'none' }}>
                      {viewMode === 'focus' ? '8-Day Window' : `${monthDays.length} Days`}
                    </span>
                  </div>
                </th>

                {/* Day Columns */}
                {displayedDays.map((d) => {
                  const isFocus = viewMode === 'focus';
                  const matchesDayFilter =
                    selectedWeekdayFilter !== null && d.dayOfWeek === selectedWeekdayFilter;
                  let cellClass = 'routine-th-day';
                  if (isFocus) cellClass += ' focus-col';
                  if (d.isWeekend) cellClass += ' weekend';
                  if (d.isPast) cellClass += ' past';
                  if (d.isFuture) cellClass += ' future';
                  if (d.isToday) cellClass += ' today';
                  if (matchesDayFilter && !d.isToday) cellClass += ' day-filter-match';

                  return (
                    <th key={d.isoKey} className={cellClass} scope="col">
                      {isFocus ? (
                        <div className="routine-th-focus-inner">
                          {d.isToday ? (
                            <span className="routine-today-pill">
                              <span className="routine-today-pulse" />
                              TODAY
                            </span>
                          ) : (
                            <span className={`routine-rel-label ${d.isFuture ? 'future' : 'past'}`}>
                              {d.relativeLabel}
                            </span>
                          )}
                          <div className="routine-focus-daynum">{d.day}</div>
                          <div className="routine-focus-weekday">
                            {d.weekdayShort}, {d.monthShort}
                          </div>
                          {d.isToday && todayStats.total > 0 && (
                            <span className="routine-today-progress-badge">
                              {todayStats.done}/{todayStats.total} done
                            </span>
                          )}
                        </div>
                      ) : (
                        <>
                          <div style={{ fontSize: 11, fontWeight: d.isToday ? 800 : 600 }}>{d.day}</div>
                          <div
                            style={{
                              fontSize: 9,
                              color: d.isToday
                                ? 'var(--primary)'
                                : d.isWeekend
                                ? 'var(--secondary)'
                                : 'var(--on-surface-variant)',
                              fontWeight: d.isToday ? 700 : 400,
                            }}
                          >
                            {d.weekdayTiny}
                          </div>
                        </>
                      )}
                    </th>
                  );
                })}

                {/* Summary Score Column */}
                <th className="routine-th-score" scope="col">
                  {viewMode === 'focus' ? 'Window' : 'Score'}
                </th>
              </tr>
            </thead>

            <tbody id="habitTableBody">
              {filteredHabits.map((habit) => {
                // Score over scheduled past+today days in the current window (or month-to-date)
                const scoreDays = (viewMode === 'focus' ? displayedDays : monthDays).filter(
                  (d) => !d.isFuture && isHabitScheduledOnDay(habit, d)
                );
                let completedCount = 0;
                for (const d of scoreDays) {
                  if (getHabitDayState(habit, d, todayDate) === 'done') completedCount++;
                }
                const scorePercent =
                  scoreDays.length > 0 ? Math.round((completedCount / scoreDays.length) * 100) : 0;
                const scheduledToday = isHabitScheduledOnDay(habit, todayInfo);
                const todayDone = scheduledToday && getHabitDayState(habit, todayInfo, todayDate) === 'done';
                const scheduleBadge = formatScheduleBadge(habit.scheduledDays);
                const isWeekendOnly = isSameDaySet(normalizeScheduledDays(habit.scheduledDays), [0, 6]);

                const isDragging = draggedHabitId === habit.id;
                const isDropBefore =
                  dropTarget?.habitId === habit.id && dropTarget?.position === 'before';
                const isDropAfter =
                  dropTarget?.habitId === habit.id && dropTarget?.position === 'after';
                const isJustMoved = recentlyMovedId === habit.id;

                let rowClass = 'routine-row';
                if (isDragging) rowClass += ' is-dragging';
                if (isDropBefore) rowClass += ' drop-before';
                if (isDropAfter) rowClass += ' drop-after';
                if (isJustMoved) rowClass += ' just-moved';

                return (
                  <tr
                    key={habit.id}
                    className={rowClass}
                    draggable={filteredHabits.length > 1}
                    onDragStart={(e) => handleHabitDragStart(e, habit.id)}
                    onDragOver={(e) => handleHabitDragOver(e, habit.id)}
                    onDrop={(e) => handleHabitDrop(e, habit.id)}
                    onDragEnd={handleHabitDragEnd}
                  >
                    {/* Sticky Habit Info Cell */}
                    <td className="routine-td-habit">
                      <div className="routine-habit-content">
                        <div className="routine-habit-left">
                          {filteredHabits.length > 1 && (
                            <span
                              role="button"
                              tabIndex={0}
                              className="routine-drag-handle"
                              title="Drag to reorder (or press ↑ / ↓)"
                              aria-label={`Reorder ${habit.name}. Drag or press Up and Down arrows.`}
                              onKeyDown={(e) => handleHandleKeyDown(e, habit.id)}
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                                drag_indicator
                              </span>
                            </span>
                          )}
                          <span
                            className="routine-habit-dot"
                            style={{ background: habit.dotColor || 'var(--primary)' }}
                          />
                          <div className="routine-habit-text">
                            <div className="routine-habit-name-row">
                              <span className="routine-habit-name" title={habit.name}>
                                {habit.name}
                              </span>
                              {scheduleBadge && (
                                <button
                                  type="button"
                                  className={`routine-schedule-badge ${isWeekendOnly ? 'weekend' : ''}`}
                                  onClick={() => handleOpenEditModal(habit)}
                                  title={`${formatScheduleSummary(habit.scheduledDays)} — click to edit schedule`}
                                >
                                  {scheduleBadge}
                                </button>
                              )}
                            </div>
                            <span className="routine-habit-target" title={habit.target}>
                              {habit.target || 'Daily practice'}
                            </span>
                          </div>
                        </div>

                        {/* Inline actions (Edit, Delete) on hover/focus */}
                        <div className="routine-row-actions">
                          <button
                            type="button"
                            className="routine-row-action-btn"
                            onClick={() => handleOpenEditModal(habit)}
                            title="Edit routine & schedule"
                            aria-label={`Edit ${habit.name}`}
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                              edit
                            </span>
                          </button>
                          <button
                            type="button"
                            className="routine-row-action-btn delete"
                            onClick={() => handleRequestDeleteHabit(habit)}
                            title="Delete routine"
                            aria-label={`Delete ${habit.name}`}
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                              delete
                            </span>
                          </button>
                        </div>
                      </div>
                    </td>

                    {/* Interactive Day Check Cells */}
                    {displayedDays.map((d) => {
                      const isFocus = viewMode === 'focus';
                      const isScheduled = isHabitScheduledOnDay(habit, d);
                      const state = getHabitDayState(habit, d, todayDate);
                      const matchesDayFilter =
                        selectedWeekdayFilter !== null && d.dayOfWeek === selectedWeekdayFilter;

                      let tdClass = 'routine-td-day';
                      if (isFocus) tdClass += ' focus-col';
                      if (d.isWeekend) tdClass += ' weekend';
                      if (d.isPast) tdClass += ' past';
                      if (d.isFuture) tdClass += ' future';
                      if (d.isToday) tdClass += ' today';
                      if (!isScheduled) tdClass += ' offday';
                      if (matchesDayFilter && !d.isToday) tdClass += ' day-filter-match';

                      // If routine is not scheduled for this weekday and has no legacy mark, render quiet off-day slot
                      if (!isScheduled && !state) {
                        return (
                          <td key={d.isoKey} className={tdClass}>
                            <span
                              className={`routine-cell-offday ${isFocus ? 'focus-cell' : ''} ${
                                d.isToday ? 'today-cell' : ''
                              }`}
                              title={`${habit.name} is not scheduled on ${WEEKDAY_FULL[d.dayOfWeek]}s`}
                              aria-label={`${habit.name} not scheduled on ${d.weekdayShort} ${d.day} ${d.monthShort}`}
                            >
                              ·
                            </span>
                          </td>
                        );
                      }

                      let btnClass = 'routine-cell-btn';
                      if (isFocus) btnClass += ' focus-cell';
                      if (d.isToday) btnClass += ' today-cell';
                      if (d.isFuture) btnClass += ' future-cell';

                      let btnContent = null;
                      if (state === 'done') {
                        btnClass += ' done';
                        btnContent = (
                          <span
                            className="material-symbols-outlined"
                            style={{ fontSize: isFocus && d.isToday ? 19 : isFocus ? 16 : 14 }}
                          >
                            check
                          </span>
                        );
                      } else if (state === 'rest') {
                        btnClass += ' rest';
                        btnContent = '–';
                      } else {
                        btnClass += ' empty';
                        if (isFocus && d.isToday) {
                          btnContent = (
                            <span
                              className="material-symbols-outlined"
                              style={{ fontSize: 16, opacity: 0.45 }}
                            >
                              check
                            </span>
                          );
                        }
                      }

                      return (
                        <td key={d.isoKey} className={tdClass}>
                          <button
                            type="button"
                            className={btnClass}
                            onClick={() => handleCellToggle(habit.id, d)}
                            aria-label={`${habit.name} on ${d.weekdayShort} ${d.day} ${d.monthShort}: ${
                              state || 'not marked'
                            }`}
                            title={`${d.relativeLabel} (${d.weekdayShort}, ${d.day} ${d.monthShort}): ${
                              state === 'done'
                                ? 'Completed (Click for rest day)'
                                : state === 'rest'
                                ? 'Rest Day (Click to clear)'
                                : d.isToday
                                ? 'Due Today — Click to mark done'
                                : d.isFuture
                                ? 'Upcoming — Click to pre-mark'
                                : 'Empty — Click to mark done'
                            }`}
                          >
                            {btnContent}
                          </button>
                        </td>
                      );
                    })}

                    {/* Score cell with count & animated progress bar */}
                    <td className="routine-td-score">
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6 }}>
                        {viewMode === 'focus' && (
                          <span
                            className={`routine-today-dot-indicator ${
                              !scheduledToday ? 'offday' : todayDone ? 'done' : ''
                            }`}
                            title={
                              !scheduledToday
                                ? `Off-day (${todayInfo.weekdayShort})`
                                : todayDone
                                ? 'Completed today'
                                : 'Pending today'
                            }
                          />
                        )}
                        <span className="routine-score-text">
                          {completedCount} / {scoreDays.length}
                        </span>
                      </div>
                      <div className="routine-progress-track">
                        <div
                          className="routine-progress-fill"
                          style={{ width: `${Math.min(scorePercent, 100)}%` }}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredHabits.length === 0 && (
                <tr>
                  <td
                    colSpan={displayedDays.length + 2}
                    style={{ textAlign: 'center', padding: '44px 20px', color: 'var(--on-surface-variant)' }}
                  >
                    <p style={{ margin: 0, fontWeight: 500 }}>
                      {habits.length === 0
                        ? 'No habits or routines added yet.'
                        : selectedWeekdayFilter !== null
                        ? `No routines scheduled for ${WEEKDAY_FULL[selectedWeekdayFilter]}s${
                            activeCategory !== 'all' ? ' in this category' : ''
                          }.`
                        : 'No habits found in this category.'}
                    </p>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginTop: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
                      {habits.length === 0 ? (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => handleOpenAddModal()}
                        >
                          Add your first routine
                        </button>
                      ) : (
                        <>
                          {selectedWeekdayFilter !== null && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => handleOpenAddModal([selectedWeekdayFilter])}
                            >
                              Add routine for {WEEKDAY_SHORT[selectedWeekdayFilter]}
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              setActiveCategory('all');
                              setDayFilter('all');
                            }}
                          >
                            Show all routines
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 6. Add / Edit Routine Modal */}
      {isAddModalOpen && (
        <div
          className="routine-modal-backdrop"
          onClick={() => setIsAddModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="routine-modal-heading"
        >
          <div className="routine-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="routine-modal-header">
              <h2 id="routine-modal-heading" className="routine-modal-title">
                {editingHabit ? 'Edit Routine Habit' : 'Add New Routine Habit'}
              </h2>
              <button
                type="button"
                className="routine-row-action-btn"
                onClick={() => setIsAddModalOpen(false)}
                aria-label="Close modal"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
                  close
                </span>
              </button>
            </div>

            <form onSubmit={handleSaveHabit}>
              <div className="routine-modal-body">
                <div className="routine-form-group">
                  <label htmlFor="habitName">Routine Name</label>
                  <input
                    id="habitName"
                    type="text"
                    required
                    className="routine-form-input"
                    placeholder="e.g. Weekend Grocery Prep, Long Run, Read 20 mins"
                    value={habitForm.name}
                    onChange={(e) => setHabitForm({ ...habitForm, name: e.target.value })}
                    autoFocus
                  />
                </div>

                <div className="routine-form-group">
                  <label htmlFor="habitTarget">Target / Guideline</label>
                  <input
                    id="habitTarget"
                    type="text"
                    className="routine-form-input"
                    placeholder="e.g. 15 pages before bed, 500ml water"
                    value={habitForm.target}
                    onChange={(e) => setHabitForm({ ...habitForm, target: e.target.value })}
                  />
                </div>

                {/* Days of the Week Schedule Picker */}
                <div className="routine-form-group">
                  <div className="routine-weekday-header">
                    <label id="habit-days-label">Visible Days</label>
                    <div className="routine-preset-group" role="group" aria-label="Schedule presets">
                      {SCHEDULE_PRESETS.map((preset) => {
                        const isActive = isSameDaySet(habitForm.scheduledDays, preset.days);
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            className={`routine-preset-btn ${isActive ? 'active' : ''}`}
                            aria-pressed={isActive}
                            onClick={() => handleSelectSchedulePreset(preset.days)}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div
                    className="routine-weekday-grid"
                    role="group"
                    aria-labelledby="habit-days-label"
                  >
                    {WEEKDAY_DISPLAY_ORDER.map((dayIdx) => {
                      const isSelected = habitForm.scheduledDays.includes(dayIdx);
                      const isWeekend = dayIdx === 0 || dayIdx === 6;
                      return (
                        <button
                          key={dayIdx}
                          type="button"
                          className={`routine-weekday-btn ${isWeekend ? 'weekend' : ''} ${
                            isSelected ? 'selected' : ''
                          }`}
                          aria-pressed={isSelected}
                          aria-label={WEEKDAY_FULL[dayIdx]}
                          onClick={() => handleToggleFormWeekday(dayIdx)}
                        >
                          <span className="routine-weekday-btn-short">{WEEKDAY_SHORT[dayIdx]}</span>
                          <span className="routine-weekday-btn-check" aria-hidden="true">
                            {isSelected ? (
                              <span className="material-symbols-outlined" style={{ fontSize: 12 }}>
                                check
                              </span>
                            ) : (
                              '·'
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <p
                    className={`routine-weekday-summary ${
                      habitForm.scheduledDays.length === 0 ? 'error' : ''
                    }`}
                  >
                    {formatScheduleSummary(habitForm.scheduledDays)}
                  </p>
                </div>

                {/* Category + Accent Swatches in a balanced 2-column row */}
                <div className="routine-form-row-2col">
                  <div className="routine-form-group">
                    <label htmlFor="habitCategory">Category</label>
                    <select
                      id="habitCategory"
                      className="routine-form-select"
                      value={habitForm.category}
                      onChange={(e) => setHabitForm({ ...habitForm, category: e.target.value })}
                    >
                      <option value="morning">Morning Routine</option>
                      <option value="mind">Mind &amp; Focus</option>
                      <option value="body">Physical Health</option>
                    </select>
                  </div>

                  <div className="routine-form-group">
                    <label id="habit-color-label">Accent Color</label>
                    <div
                      className="routine-color-swatches"
                      role="radiogroup"
                      aria-labelledby="habit-color-label"
                    >
                      {ACCENT_COLORS.map((c) => {
                        const isSelected = habitForm.dotColor === c.value;
                        return (
                          <button
                            key={c.value}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            className={`routine-color-swatch ${isSelected ? 'selected' : ''}`}
                            onClick={() => setHabitForm({ ...habitForm, dotColor: c.value })}
                            title={c.label}
                            aria-label={c.label}
                          >
                            <span
                              className="routine-color-swatch-dot"
                              style={{ background: c.value }}
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              <div className="routine-modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setIsAddModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={!habitForm.name.trim() || habitForm.scheduledDays.length === 0}
                >
                  {editingHabit ? 'Save Changes' : 'Create Routine'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 7. Delete Routine Confirmation Modal */}
      {habitToDelete && (
        <div
          className="routine-modal-backdrop"
          onClick={() => setHabitToDelete(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-routine-title"
        >
          <div
            className="routine-modal-card"
            style={{ maxWidth: 460 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ padding: '24px 24px 20px' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 12,
                    background: 'rgba(186, 26, 26, 0.12)',
                    color: 'var(--error, #ba1a1a)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 24 }}>
                    delete_forever
                  </span>
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h2
                    id="delete-routine-title"
                    style={{
                      fontFamily: 'var(--font-serif)',
                      fontSize: '1.35rem',
                      fontWeight: 600,
                      color: 'var(--on-surface)',
                      margin: '0 0 6px',
                    }}
                  >
                    Delete Routine?
                  </h2>
                  <p
                    style={{
                      margin: 0,
                      fontSize: '0.92rem',
                      lineHeight: 1.5,
                      color: 'var(--on-surface-variant)',
                    }}
                  >
                    Are you sure you want to remove <strong>“{habitToDelete.name}”</strong> from your routine checklist?
                  </p>
                </div>
              </div>

              <div
                style={{
                  marginTop: 18,
                  padding: '10px 14px',
                  borderRadius: 8,
                  background: 'var(--surface-container-low, #f1f3fd)',
                  border: '1px solid var(--outline-variant, #bec9c0)',
                  fontSize: '0.83rem',
                  color: 'var(--on-surface-variant)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 18, color: 'var(--secondary)' }}>
                  info
                </span>
                <span>All tracked completion history for this routine will be permanently removed.</span>
              </div>
            </div>

            <div className="routine-modal-footer">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setHabitToDelete(null)}
                autoFocus
              >
                Keep Routine
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={handleConfirmDeleteHabit}
                style={{
                  background: 'var(--error, #ba1a1a)',
                  color: '#ffffff',
                  borderColor: 'var(--error, #ba1a1a)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontWeight: 600,
                }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                  delete
                </span>
                <span>Delete Routine</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 8. Clear All Routines Confirmation Modal */}
      {isResetModalOpen && (
        <div
          className="routine-modal-backdrop"
          onClick={() => setIsResetModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-routine-title"
        >
          <div
            className="routine-modal-card"
            style={{ maxWidth: 460 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ padding: '24px 24px 20px' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 12,
                    background: 'var(--surface-container-high, #f1f5f9)',
                    color: 'var(--primary, #2563eb)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 24 }}>
                    restart_alt
                  </span>
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h2
                    id="reset-routine-title"
                    style={{
                      fontFamily: 'var(--font-serif)',
                      fontSize: '1.35rem',
                      fontWeight: 600,
                      color: 'var(--on-surface)',
                      margin: '0 0 6px',
                    }}
                  >
                    Clear All Routines?
                  </h2>
                  <p
                    style={{
                      margin: 0,
                      fontSize: '0.92rem',
                      lineHeight: 1.5,
                      color: 'var(--on-surface-variant)',
                    }}
                  >
                    This will remove all habits and tracked history from your routine checklist so you can start fresh.
                  </p>
                </div>
              </div>
            </div>

            <div className="routine-modal-footer">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setIsResetModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleConfirmResetDefaults}
              >
                Clear Checklist
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 9. Subtle Routine Status Toast */}
      {routineNotice && (
        <div className="routine-toast" role="status" aria-live="polite">
          <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
            check_circle
          </span>
          <span>{routineNotice}</span>
        </div>
      )}
    </main>
  );
}

export default MonthlyRoutineChecklist;
