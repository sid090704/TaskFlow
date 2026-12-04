
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  Activity,
  Bell,
  Check,
  CheckCheck,
  ClipboardList,
  Flag,
  FolderKanban,
  LoaderCircle,
  MessageCircle,
  Pencil,
  RefreshCw,
  ShieldCheck,
  UserMinus,
  UserPlus,
} from "lucide-react";

import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "./notificationApi";

import "./notifications.css";

const notificationTypes = {
  PROJECT_UPDATED: {
    title: "Project updated",
    category: "Project",
    icon: Pencil,
    color: "project",
  },
  PROJECT_MEMBER_ADDED: {
    title: "Added to project",
    category: "Membership",
    icon: UserPlus,
    color: "membership",
  },
  PROJECT_MEMBER_REMOVED: {
    title: "Removed from project",
    category: "Membership",
    icon: UserMinus,
    color: "membership",
  },
  PROJECT_MEMBER_ROLE_CHANGED: {
    title: "Project role changed",
    category: "Membership",
    icon: ShieldCheck,
    color: "membership",
  },
  TASK_ASSIGNED: {
    title: "Task assigned",
    category: "Task",
    icon: ClipboardList,
    color: "task",
  },
  TASK_STATUS_CHANGED: {
    title: "Task status changed",
    category: "Task",
    icon: Activity,
    color: "task",
  },
  TASK_PRIORITY_CHANGED: {
    title: "Task priority changed",
    category: "Task",
    icon: Flag,
    color: "task",
  },
  COMMENT_CREATED: {
    title: "New comment",
    category: "Comment",
    icon: MessageCircle,
    color: "comment",
  },
};

function getNotificationMeta(notification) {
  const config = notificationTypes[notification.notification_type];

  if (config) {
    return config;
  }

  const fallbackTitle = notification.notification_type
    ? notification.notification_type
        .toLowerCase()
        .split("_")
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(" ")
    : "Notification";

  return {
    title: fallbackTitle,
    category: notification.task_id
      ? "Task"
      : notification.project_id
        ? "Project"
        : "General",
    icon: Bell,
    color: "general",
  };
}

function formatNotificationDate(value) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function getNotificationDestination(notification) {
  if (notification.project_id && notification.task_id) {
    return `/projects/${notification.project_id}/tasks/${notification.task_id}`;
  }

  if (notification.project_id) {
    return `/projects/${notification.project_id}`;
  }

  return null;
}

function NotificationsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [activeFilter, setActiveFilter] = useState("all");

  const {
    data: notifications = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => getNotifications(),
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
  });

  const markReadMutation = useMutation({
    mutationFn: markNotificationRead,
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["notifications"],
      });
    },
  });

  const markAllMutation = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["notifications"],
      });
    },
  });

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.is_read).length,
    [notifications]
  );

  const filteredNotifications = useMemo(() => {
    if (activeFilter === "unread") {
      return notifications.filter((item) => !item.is_read);
    }

    return notifications;
  }, [notifications, activeFilter]);

  const handleNotificationClick = async (notification) => {
    if (!notification.is_read) {
      try {
        await markReadMutation.mutateAsync(notification.id);
      } catch {
        return;
      }
    }

    const destination = getNotificationDestination(notification);

    if (destination) {
      navigate(destination);
    }
  };

  const handleMarkAllRead = () => {
    if (unreadCount > 0 && !markAllMutation.isPending) {
      markAllMutation.mutate();
    }
  };

  return (
    <div className="notifications-page">
      <div className="notifications-heading">
        <div>
          <p className="notifications-eyebrow">YOUR WORKSPACE</p>
          <h2>Notifications</h2>
          <p className="notifications-subtitle">
            Stay up to date with activity across your projects.
          </p>
        </div>

        <button
          type="button"
          className="notifications-mark-all"
          onClick={handleMarkAllRead}
          disabled={unreadCount === 0 || markAllMutation.isPending}
        >
          {markAllMutation.isPending ? (
            <LoaderCircle size={16} className="notification-spinning" />
          ) : (
            <CheckCheck size={16} />
          )}
          Mark all as read
        </button>
      </div>

      <div className="notifications-summary">
        <div className="notifications-summary-icon">
          <Bell size={21} />
        </div>

        <div>
          <strong>
            {unreadCount === 0
              ? "You're all caught up"
              : `${unreadCount} unread notification${unreadCount === 1 ? "" : "s"}`}
          </strong>
          <span>
            {notifications.length} total notification
            {notifications.length === 1 ? "" : "s"}
          </span>
        </div>
      </div>

      <div className="notifications-toolbar">
        <div className="notifications-filters">
          <button
            type="button"
            className={activeFilter === "all" ? "active" : ""}
            onClick={() => setActiveFilter("all")}
          >
            All
            <span>{notifications.length}</span>
          </button>

          <button
            type="button"
            className={activeFilter === "unread" ? "active" : ""}
            onClick={() => setActiveFilter("unread")}
          >
            Unread
            <span>{unreadCount}</span>
          </button>
        </div>

        <button
          type="button"
          className="notifications-refresh"
          onClick={() => refetch()}
          disabled={isLoading}
          aria-label="Refresh notifications"
        >
          <RefreshCw
            size={16}
            className={isLoading ? "notification-spinning" : ""}
          />
          Refresh
        </button>
      </div>

      {isLoading ? (
        <div className="notifications-state">
          <LoaderCircle size={28} className="notification-spinning" />
          <p>Loading your notifications...</p>
        </div>
      ) : isError ? (
        <div className="notifications-state notifications-error">
          <Bell size={28} />
          <h3>Couldn't load notifications</h3>
          <p>Something went wrong while fetching your notifications.</p>
          <button type="button" onClick={() => refetch()}>
            Try again
          </button>
        </div>
      ) : filteredNotifications.length === 0 ? (
        <div className="notifications-state">
          <div className="notifications-empty-icon">
            {activeFilter === "unread" ? (
              <CheckCheck size={27} />
            ) : (
              <Bell size={27} />
            )}
          </div>

          <h3>
            {activeFilter === "unread"
              ? "No unread notifications"
              : "No notifications yet"}
          </h3>

          <p>
            {activeFilter === "unread"
              ? "You're all caught up. New unread activity will appear here."
              : "When there's activity in your projects, you'll see it here."}
          </p>

          {activeFilter === "unread" && (
            <button
              type="button"
              className="notifications-show-all"
              onClick={() => setActiveFilter("all")}
            >
              View all notifications
            </button>
          )}
        </div>
      ) : (
        <div className="notifications-list">
          {filteredNotifications.map((notification) => {
            const destination = getNotificationDestination(notification);
            const meta = getNotificationMeta(notification);
            const NotificationIcon = meta.icon;

            return (
              <div
                key={notification.id}
                className={`notification-item ${
                  notification.is_read ? "is-read" : "is-unread"
                }`}
              >
                <div
                  className={`notification-item-icon notification-icon-${meta.color}`}
                >
                  <NotificationIcon size={19} />
                </div>

                <button
                  type="button"
                  className="notification-content"
                  onClick={() => handleNotificationClick(notification)}
                >
                  <span className="notification-title-row">
                    <span className="notification-title">{meta.title}</span>
                    <span className={`notification-category category-${meta.color}`}>
                      {meta.category}
                    </span>
                    {!notification.is_read && (
                      <span className="notification-unread-dot" />
                    )}
                  </span>

                  <span className="notification-message">
                    {notification.message}
                  </span>

                  <span className="notification-date">
                    {formatNotificationDate(notification.created_at)}
                  </span>

                  {destination && (
                    <span className="notification-view-link">
                      View {notification.task_id ? "task" : "project"}
                    </span>
                  )}
                </button>

                <div className="notification-item-actions">
                  {!notification.is_read ? (
                    <button
                      type="button"
                      className="notification-read-button"
                      title="Mark as read"
                      aria-label="Mark notification as read"
                      disabled={markReadMutation.isPending}
                      onClick={() => markReadMutation.mutate(notification.id)}
                    >
                      <Check size={17} />
                    </button>
                  ) : (
                    <span
                      className="notification-read-indicator"
                      title="Read"
                    >
                      <CheckCheck size={16} />
                    </span>
                  )}

                  {destination && (
                    <Link
                      to={destination}
                      className="notification-open-link"
                      onClick={async (event) => {
                        event.preventDefault();
                        await handleNotificationClick(notification);
                      }}
                    >
                      Open
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {markReadMutation.isError && (
        <p className="notifications-mutation-error">
          Couldn't update that notification. Please try again.
        </p>
      )}

      {markAllMutation.isError && (
        <p className="notifications-mutation-error">
          Couldn't mark all notifications as read. Please try again.
        </p>
      )}
    </div>
  );
}

export default NotificationsPage;
