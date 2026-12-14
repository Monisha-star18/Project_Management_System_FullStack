function parseLocalDate(value) {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year
    || date.getMonth() !== month - 1
    || date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

export function getTaskDeadlineState(task, now = new Date()) {
  if (String(task.status).toLowerCase() === "completed" || !task.due_date) return null;

  const dueValue = String(task.due_date);
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(dueValue);
  if (dateOnly) {
    const dueDate = parseLocalDate(dueValue);
    if (!dueDate) return null;

    const dueExclusive = new Date(dueDate);
    dueExclusive.setDate(dueExclusive.getDate() + 1);
    if (now >= dueExclusive) return "overdue";

    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    return dueDate <= tomorrow ? "due-soon" : null;
  }

  const dueAt = new Date(dueValue);
  if (Number.isNaN(dueAt.getTime())) return null;
  if (dueAt < now) return "overdue";
  if (dueAt.getTime() - now.getTime() <= 24 * 60 * 60 * 1000) return "due-soon";
  return null;
}
