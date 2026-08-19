import {
  useCallback,
  useEffect,
  useState,
} from "react";

import {
  useNavigate,
} from "react-router";

import { useAuth } from "../auth/AuthContext";
import { supabase } from "../lib/supabase";

type NotificationType =
  | "transport_assigned"
  | "replacement_assigned"
  | "request_accepted"
  | "request_declined"
  | "driver_declined"
  | "request_ready";

type AppNotification = {
  id: string;

  user_id: string;

  type: NotificationType;

  title: string;

  message: string;

  link:
    | string
    | null;

  request_id:
    | string
    | null;

  assignment_id:
    | string
    | null;

  is_read: boolean;

  read_at:
    | string
    | null;

  created_at: string;
};

function formatNotificationTime(
  createdAt: string,
) {
  const date =
    new Date(createdAt);

  const now =
    new Date();

  const difference =
    now.getTime() -
    date.getTime();

  const minutes =
    Math.floor(
      difference /
        60000,
    );

  if (minutes < 1) {
    return "Just now";
  }

  if (minutes < 60) {
    return `${minutes}m ago`;
  }

  const hours =
    Math.floor(
      minutes / 60,
    );

  if (hours < 24) {
    return `${hours}h ago`;
  }

  return new Intl.DateTimeFormat(
    "en-GB",
    {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    },
  ).format(date);
}

function NotificationCenter() {
  const navigate =
    useNavigate();

  const {
    profile,
  } = useAuth();

  const [
    notifications,
    setNotifications,
  ] =
    useState<
      AppNotification[]
    >([]);

  const [
    unreadCount,
    setUnreadCount,
  ] = useState(0);

  const [
    open,
    setOpen,
  ] = useState(false);

  const [
    loading,
    setLoading,
  ] = useState(false);

  const [
    errorMessage,
    setErrorMessage,
  ] = useState("");

  const loadNotifications =
    useCallback(
      async () => {
        if (!profile?.id) {
          setNotifications([]);
          setUnreadCount(0);

          return;
        }

        setErrorMessage("");

        const [
          notificationsResult,
          countResult,
        ] =
          await Promise.all([
            supabase
              .from(
                "notifications",
              )
              .select(`
                id,
                user_id,
                type,
                title,
                message,
                link,
                request_id,
                assignment_id,
                is_read,
                read_at,
                created_at
              `)
              .eq(
                "user_id",
                profile.id,
              )
              .order(
                "created_at",
                {
                  ascending:
                    false,
                },
              )
              .limit(20),

            supabase
              .from(
                "notifications",
              )
              .select(
                "id",
                {
                  count:
                    "exact",

                  head:
                    true,
                },
              )
              .eq(
                "user_id",
                profile.id,
              )
              .eq(
                "is_read",
                false,
              ),
          ]);

        if (
          notificationsResult.error
        ) {
          console.error(
            "Load notifications error:",
            notificationsResult.error,
          );

          setErrorMessage(
            "Could not load notifications.",
          );

          return;
        }

        if (
          countResult.error
        ) {
          console.error(
            "Notification count error:",
            countResult.error,
          );
        }

        setNotifications(
          (
            notificationsResult.data ??
            []
          ) as AppNotification[],
        );

        setUnreadCount(
          countResult.count ??
            0,
        );
      },
      [profile?.id],
    );

  useEffect(() => {
    if (
      !profile?.id ||
      profile.must_change_password
    ) {
      return;
    }

    void loadNotifications();

    const channel =
      supabase
        .channel(
          `notifications-${profile.id}`,
        )
        .on(
          "postgres_changes",
          {
            event: "*",
            schema:
              "public",
            table:
              "notifications",

            filter:
              `user_id=eq.${profile.id}`,
          },
          () => {
            void loadNotifications();
          },
        )
        .subscribe();

    const interval =
      window.setInterval(
        () => {
          void loadNotifications();
        },
        30000,
      );

    function handleFocus() {
      void loadNotifications();
    }

    window.addEventListener(
      "focus",
      handleFocus,
    );

    return () => {
      window.clearInterval(
        interval,
      );

      window.removeEventListener(
        "focus",
        handleFocus,
      );

      void supabase.removeChannel(
        channel,
      );
    };
  }, [
    profile?.id,
    profile?.must_change_password,
    loadNotifications,
  ]);

  async function markAsRead(
    notification:
      AppNotification,
  ) {
    if (
      !profile ||
      notification.is_read
    ) {
      return;
    }

    const readAt =
      new Date().toISOString();

    const {
      error,
    } = await supabase
      .from(
        "notifications",
      )
      .update({
        is_read:
          true,

        read_at:
          readAt,
      })
      .eq(
        "id",
        notification.id,
      )
      .eq(
        "user_id",
        profile.id,
      );

    if (error) {
      console.error(
        "Mark notification read error:",
        error,
      );

      return;
    }

    setNotifications(
      (current) =>
        current.map(
          (item) =>
            item.id ===
            notification.id
              ? {
                  ...item,

                  is_read:
                    true,

                  read_at:
                    readAt,
                }
              : item,
        ),
    );

    setUnreadCount(
      (current) =>
        Math.max(
          0,
          current - 1,
        ),
    );
  }

  async function markAllAsRead() {
    if (
      !profile ||
      unreadCount === 0
    ) {
      return;
    }

    setLoading(true);

    try {
      const readAt =
        new Date()
          .toISOString();

      const {
        error,
      } = await supabase
        .from(
          "notifications",
        )
        .update({
          is_read:
            true,

          read_at:
            readAt,
        })
        .eq(
          "user_id",
          profile.id,
        )
        .eq(
          "is_read",
          false,
        );

      if (error) {
        console.error(
          "Mark all notifications error:",
          error,
        );

        setErrorMessage(
          "Could not mark notifications as read.",
        );

        return;
      }

      setNotifications(
        (current) =>
          current.map(
            (notification) => ({
              ...notification,

              is_read:
                true,

              read_at:
                notification.read_at ??
                readAt,
            }),
          ),
      );

      setUnreadCount(0);
    } finally {
      setLoading(false);
    }
  }

  async function handleNotificationClick(
    notification:
      AppNotification,
  ) {
    await markAsRead(
      notification,
    );

    setOpen(false);

    if (
      notification.link
    ) {
      navigate(
        notification.link,
      );
    }
  }

  if (
    !profile ||
    profile.must_change_password
  ) {
    return null;
  }

  return (
    <div className="notification-center">
      <button
        type="button"
        className="notification-bell"
        aria-label="Notifications"
        onClick={() =>
          setOpen(
            (current) =>
              !current,
          )
        }
      >
        <span
          className="notification-bell-icon"
          aria-hidden="true"
        >
          🔔
        </span>

        {unreadCount >
          0 && (
          <span className="notification-badge">
            {unreadCount >
            99
              ? "99+"
              : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="notification-panel">
          <div className="notification-header">
            <div>
              <h3>
                Notifications
              </h3>

              <div className="notification-header-subtitle">
                {unreadCount ===
                0
                  ? "No unread notifications"
                  : `${unreadCount} unread`}
              </div>
            </div>

            {unreadCount >
              0 && (
              <button
                type="button"
                className="notification-mark-all"
                disabled={
                  loading
                }
                onClick={() => {
                  void markAllAsRead();
                }}
              >
                Mark all read
              </button>
            )}
          </div>

          {errorMessage && (
            <div className="notification-error">
              {
                errorMessage
              }
            </div>
          )}

          <div className="notification-list">
            {notifications.length ===
            0 ? (
              <div className="notification-empty">
                No notifications yet.
              </div>
            ) : (
              notifications.map(
                (
                  notification,
                ) => (
                  <button
                    type="button"
                    key={
                      notification.id
                    }
                    className={
                      notification.is_read
                        ? "notification-item"
                        : "notification-item notification-item-unread"
                    }
                    onClick={() => {
                      void handleNotificationClick(
                        notification,
                      );
                    }}
                  >
                    <div className="notification-item-top">
                      <strong>
                        {
                          notification.title
                        }
                      </strong>

                      {!notification.is_read && (
                        <span className="notification-unread-dot" />
                      )}
                    </div>

                    <div className="notification-message">
                      {
                        notification.message
                      }
                    </div>

                    <div className="notification-time">
                      {formatNotificationTime(
                        notification.created_at,
                      )}
                    </div>
                  </button>
                ),
              )
            )}
          </div>

          <div className="notification-footer">
            Showing latest 20
            notifications
          </div>
        </div>
      )}
    </div>
  );
}

export default NotificationCenter;