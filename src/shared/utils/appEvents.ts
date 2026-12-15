
export const OPEN_NOTIFICATIONS = "krew:open-notifications";

export const openNotifications = () => {
  window.dispatchEvent(new Event(OPEN_NOTIFICATIONS));
};

export const OPEN_WHATS_NEW = "krew:open-whats-new";

export const openWhatsNew = () => {
  window.dispatchEvent(new Event(OPEN_WHATS_NEW));
};

// Something new for the bell arrived live (a room chat mention): recount.
export const NOTIFICATIONS_CHANGED = "krew:notifications-changed";

export const notificationsChanged = () => {
  window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
};
