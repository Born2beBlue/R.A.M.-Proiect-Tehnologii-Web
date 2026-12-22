const transitions = {
  ASSIGNED: ["IN_PROGRESS"],
  IN_PROGRESS: ["SUBMITTED"],
  SUBMITTED: ["APPROVED", "RETURNED"],
  RETURNED: ["IN_PROGRESS"],
  APPROVED: [],
};

export const canTransition = (from, to) => transitions[from]?.includes(to) ?? false;
