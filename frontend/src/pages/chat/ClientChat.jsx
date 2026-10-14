
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import api from "../../services/api";
import "./ClientChat.css";
import { ArrowUpRight, FileText, Mail, Paperclip, X } from "lucide-react";

function formatTime(value) {
  if (!value) return "";
  return new Date(value).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDate(value) {
  if (!value) return "";
  return new Date(value).toLocaleDateString([], {
    month: "short",
    day: "numeric",
  });
}

function getErrorMessage(error) {
  const data = error?.response?.data;

  if (typeof data === "string") return data;
  if (data?.detail) return data.detail;

  if (data && typeof data === "object") {
    const firstValue = Object.values(data)[0];
    if (Array.isArray(firstValue)) return firstValue[0];
    if (typeof firstValue === "string") return firstValue;
  }

  return "Something went wrong. Please try again.";
}

function getClientId(client) {
  return client?.id ?? client?.pk ?? "";
}

function getClientLabel(client) {
  const name =
    client?.name ||
    client?.user_name ||
    client?.user_email ||
    client?.email ||
    `Client #${getClientId(client)}`;

  const company = client?.company;
  return company && company !== name ? `${name} · ${company}` : name;
}

export default function ClientChat() {
  const { user } = useAuth();
  const isClient = user?.role === "CLIENT";
  const isHrAdmin = ["SUPER_ADMIN", "HR_ADMIN"].includes(user?.role);

  const [conversations, setConversations] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");

  const [clients, setClients] = useState([]);
  const [selectedClientId, setSelectedClientId] = useState("");
  const [openingClient, setOpeningClient] = useState(false);

  const [loadingConversations, setLoadingConversations] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [presence, setPresence] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);

  const [participantsOpen, setParticipantsOpen] = useState(false);
  const [eligibleUsers, setEligibleUsers] = useState([]);
  const [selectedParticipantIds, setSelectedParticipantIds] = useState([]);
  const [loadingParticipants, setLoadingParticipants] = useState(false);
  const [savingParticipants, setSavingParticipants] = useState(false);


  const bottomRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const shouldAutoScrollRef = useRef(true);
  const previousConversationIdRef = useRef(null);
  const fileInputRef = useRef(null);
  const creatingConversationRef = useRef(false);
  const activeConversationIdRef = useRef(null);


  const activeConversation =
    conversations.find(
      (conversation) => conversation.id === activeConversationId
    ) || null;

  const loadConversations = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingConversations(true);

      try {
        const response = await api.get("chat/conversations/");
        const data = Array.isArray(response.data)
          ? response.data
          : response.data?.results || [];

        // The client view should never display an inbox or conversation list.
        // The backend is expected to return the client's single active chat.
        setConversations(data);

        setActiveConversationId((currentId) => {
          if (currentId && data.some((item) => item.id === currentId)) {
            return currentId;
          }

          return data[0]?.id ?? null;
        });
      } catch (err) {
        if (!silent) setError(getErrorMessage(err));
      } finally {
        if (!silent) setLoadingConversations(false);
      }
    },
    []
  );

  const loadMessages = useCallback(async (conversationId, silent = false) => {
    if (!conversationId) {
      setMessages([]);
      return;
    }

    if (!silent) setLoadingMessages(true);

    try {
      const response = await api.get(
        `chat/conversations/${conversationId}/messages/`
      );

      if (activeConversationIdRef.current !== conversationId) return;

      const data = Array.isArray(response.data)
        ? response.data
        : response.data?.results || [];

      setMessages(data);

      if (!silent) {
        api
          .post(`chat/conversations/${conversationId}/read/`)
          .catch(() => {});
      }
    } catch (err) {
      if (!silent) setError(getErrorMessage(err));
    } finally {
      if (!silent) setLoadingMessages(false);
    }
  }, []);

  // Load and refresh conversations.
  useEffect(() => {
    loadConversations();

    const interval = window.setInterval(
      () => loadConversations(true),
      10000
    );

    return () => window.clearInterval(interval);
  }, [loadConversations]);

  // Automatically ensure a chat exists for a client account.
  // The backend POST must reuse the client's existing active conversation.
  useEffect(() => {
    if (!isClient || loadingConversations || conversations.length > 0) {
      return;
    }

    if (creatingConversationRef.current) return;

    let cancelled = false;

    const ensureConversation = async () => {
      creatingConversationRef.current = true;

      try {
        await api.post("chat/conversations/", { subject: "" });

        if (!cancelled) {
          await loadConversations(true);
        }
      } catch (err) {
        if (!cancelled) setError(getErrorMessage(err));
      } finally {
        creatingConversationRef.current = false;
      }
    };

    ensureConversation();

    return () => {
      cancelled = true;
    };
  }, [isClient, loadingConversations, conversations.length, loadConversations]);

  // Load the client list for HR.
  useEffect(() => {
    if (!isHrAdmin) return undefined;

    let cancelled = false;

    const loadClients = async () => {
      try {
        const response = await api.get("projects/clients/");
        const data = Array.isArray(response.data)
          ? response.data
          : response.data?.results || [];

        if (!cancelled) setClients(data);
      } catch (err) {
        if (!cancelled) setError(getErrorMessage(err));
      }
    };

    loadClients();

    return () => {
      cancelled = true;
    };
  }, [isHrAdmin]);

  // Load messages when the active chat changes.
  useEffect(() => {
    activeConversationIdRef.current = activeConversationId;
    setMessages([]);
    setError("");
    setPresence(null);

    if (activeConversationId) {
      loadMessages(activeConversationId);
    }
  }, [activeConversationId, loadMessages]);

  // Poll messages for new replies.
  useEffect(() => {
    if (!activeConversationId) return undefined;

    const interval = window.setInterval(
      () => loadMessages(activeConversationId, true),
      3000
    );

    return () => window.clearInterval(interval);
  }, [activeConversationId, loadMessages]);


  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container) return;

    // A newly selected conversation should start at the bottom
    // without scrolling the entire page.
    if (
      previousConversationIdRef.current !== activeConversationId
    ) {
      previousConversationIdRef.current = activeConversationId;
      shouldAutoScrollRef.current = true;
      container.scrollTop = container.scrollHeight;
      return;
    }

    // During polling, only follow new messages if the user
    // was already near the bottom.
    if (shouldAutoScrollRef.current) {
      container.scrollTop = container.scrollHeight;
    }
  }, [messages, activeConversationId]);


  // Update client online presence.
  useEffect(() => {
    if (!isClient) return undefined;

    const updatePresence = () => {
      api.post("chat/presence/").catch(() => {});
    };

    updatePresence();

    const interval = window.setInterval(updatePresence, 45000);
    return () => window.clearInterval(interval);
  }, [isClient]);

  // HR checks the selected client's presence.
  useEffect(() => {
    if (!isHrAdmin || !activeConversation?.client) return undefined;

    let cancelled = false;

    const loadPresence = async () => {
      try {
        const response = await api.get("chat/presence/", {
          params: { client: activeConversation.client },
        });

        if (!cancelled) setPresence(response.data);
      } catch {
        if (!cancelled) setPresence(null);
      }
    };

    loadPresence();

    const interval = window.setInterval(loadPresence, 30000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [isHrAdmin, activeConversation?.client]);

  // HR/Admin can manage the staff assigned to the selected conversation.
  const loadParticipants = useCallback(async (conversationId) => {
    if (!isHrAdmin || !conversationId) return;

    setLoadingParticipants(true);
    setError("");

    try {
      const response = await api.get(
        `chat/conversations/${conversationId}/participants/`
      );
      const data = response.data || {};
      const users = Array.isArray(data.eligible_users)
        ? data.eligible_users
        : [];

      setEligibleUsers(users);
      setSelectedParticipantIds(
        users.filter((item) => item.assigned).map((item) => item.id)
      );
    } catch (err) {
      setError(getErrorMessage(err));
      setEligibleUsers([]);
      setSelectedParticipantIds([]);
    } finally {
      setLoadingParticipants(false);
    }
  }, [isHrAdmin]);

  useEffect(() => {
    setParticipantsOpen(false);
    setEligibleUsers([]);
    setSelectedParticipantIds([]);
  }, [activeConversationId]);

  const handleSaveParticipants = async () => {
    if (!activeConversationId || savingParticipants) return;

    setSavingParticipants(true);
    setError("");

    try {
      await api.put(
        `chat/conversations/${activeConversationId}/participants/`,
        { user_ids: selectedParticipantIds }
      );

      await loadParticipants(activeConversationId);
      await loadConversations(true);
      setParticipantsOpen(false);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSavingParticipants(false);
    }
  };

  // HR opens an existing conversation or asks the backend to create one.
  const handleOpenClient = async (event) => {
    event.preventDefault();

    if (
      !selectedClientId ||
      openingClient ||
      creatingConversationRef.current
    ) {
      return;
    }

    setOpeningClient(true);
    creatingConversationRef.current = true;
    setError("");

    try {
      const existing = conversations.find(
        (conversation) =>
          String(conversation.client) === String(selectedClientId)
      );

      if (existing) {
        setActiveConversationId(existing.id);
        return;
      }

      const response = await api.post("chat/conversations/", {
        client: selectedClientId,
        subject: "",
      });

      const conversation = response.data;

      await loadConversations(true);

      if (conversation?.id) {
        setConversations((current) => {
          const exists = current.some(
            (item) => item.id === conversation.id
          );

          return exists ? current : [conversation, ...current];
        });

        setActiveConversationId(conversation.id);
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setOpeningClient(false);
      creatingConversationRef.current = false;
    }
  };

  const handleSendMessage = async (event) => {
    event.preventDefault();

    const body = draft.trim();

    if (
      (!body && !selectedFile) ||
      !activeConversationId ||
      sending
    ) {
      return;
    }

    if (selectedFile && selectedFile.size > 10 * 1024 * 1024) {
      setError("Attachments must be 10 MB or smaller.");
      return;
    }

    setSending(true);
    setError("");

    try {
      const formData = new FormData();

      if (body) formData.append("body", body);
      if (selectedFile) formData.append("attachment", selectedFile);

      await api.post(
        `chat/conversations/${activeConversationId}/messages/`,
        formData
      );

      setDraft("");
      setSelectedFile(null);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      await loadMessages(activeConversationId, true);
      await loadConversations(true);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const getConversationTitle = (conversation) => {
    if (isClient) return "HR Support";

    return (
      conversation.client_company ||
      conversation.client_name ||
      conversation.client_email ||
      "Client conversation"
    );
  };

  const getConversationSubtitle = (conversation) => {
    if (isClient) return "Your HR support team";

    return (
      conversation.client_name ||
      conversation.client_email ||
      "Client"
    );
  };

  return (
    <div
      className={`client-chat-page ${
        isClient ? "client-chat-client-view" : "client-chat-staff-view"
      }`}
    >
      <header className="client-chat-heading">
        <div>
          <span className="client-chat-eyebrow">MESSAGES</span>
          <h1>{isClient ? "Chat with HR" : "Client Chat"}</h1>
          <p>
            {isClient
              ? "Send a message directly to your HR support team."
              : "Select a client to view and reply to their messages."}
          </p>
        </div>

        <div className="client-chat-heading-status">
          <span className="client-chat-status-dot" />
          Secure messaging
        </div>
      </header>

      {error && (
        <div className="client-chat-error" role="alert">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError("")}
            aria-label="Dismiss error"
          >
            ×
          </button>
        </div>
      )}

      <div className="client-chat-workspace">
        {/* Only HR sees the inbox and client selector. */}
        {!isClient && (
          <aside className="client-chat-sidebar">
            <div className="client-chat-sidebar-top">
              <div>
                <h2>Client Inbox</h2>
                <span>
                  {loadingConversations
                    ? "Loading..."
                    : `${conversations.length} ${
                        conversations.length === 1
                          ? "conversation"
                          : "conversations"
                      }`}
                </span>
              </div>
            </div>

            {isHrAdmin && (
              <form
                className="client-chat-client-picker"
                onSubmit={handleOpenClient}
              >
              <label htmlFor="client-chat-client-select">
                Open client chat
              </label>

              <select
                id="client-chat-client-select"
                value={selectedClientId}
                onChange={(event) =>
                  setSelectedClientId(event.target.value)
                }
                disabled={openingClient || clients.length === 0}
              >
                <option value="">Select a client...</option>

                {clients.map((client) => (
                  <option
                    key={getClientId(client)}
                    value={getClientId(client)}
                  >
                    {getClientLabel(client)}
                  </option>
                ))}
              </select>

              <button
                type="submit"
                disabled={!selectedClientId || openingClient}
              >
                {openingClient ? "Opening..." : "Open chat"}
              </button>
              </form>
            )}

            <div className="client-chat-conversation-list">
              {loadingConversations ? (
                <div className="client-chat-empty">
                  Loading conversations...
                </div>
              ) : conversations.length === 0 ? (
                <div className="client-chat-empty">
                  <span className="client-chat-empty-icon"><Mail size={22} aria-hidden="true" /></span>
                  <strong>No client messages yet</strong>
                  <p>
                    Select a client above to open their conversation.
                  </p>
                </div>
              ) : (
                conversations.map((conversation) => {
                  const lastMessage = conversation.last_message;
                  const unread = conversation.unread_count || 0;
                  const title = getConversationTitle(conversation);

                  return (
                    <button
                      type="button"
                      key={conversation.id}
                      className={`client-chat-conversation ${
                        conversation.id === activeConversationId
                          ? "active"
                          : ""
                      }`}
                      onClick={() => {
                        setActiveConversationId(conversation.id);

                        if (conversation.client) {
                          setSelectedClientId(
                            String(conversation.client)
                          );
                        }
                      }}
                    >
                      <span className="client-chat-avatar">
                        {title.charAt(0).toUpperCase()}
                      </span>

                      <span className="client-chat-conversation-content">
                        <span className="client-chat-conversation-line">
                          <strong>{title}</strong>
                          <small>
                            {formatDate(
                              lastMessage?.created_at ||
                                conversation.updated_at ||
                                conversation.created_at
                            )}
                          </small>
                        </span>

                        <span className="client-chat-subtitle">
                          {getConversationSubtitle(conversation)}
                        </span>

                        <span className="client-chat-preview">
                          {lastMessage
                            ? `${lastMessage.sender_name}: ${
                                lastMessage.body || "Attachment"
                              }`
                            : "No messages yet"}
                        </span>
                      </span>

                      {unread > 0 && (
                        <span className="client-chat-unread">
                          {unread > 99 ? "99+" : unread}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </aside>
        )}

        <section className="client-chat-main">
          {!activeConversation ? (
            <div className="client-chat-welcome">
              <span className="client-chat-welcome-icon"><Mail size={22} aria-hidden="true" /></span>

              <h2>
                {isClient
                  ? "Your HR support chat"
                  : "Select a client"}
              </h2>

              <p>
                {isClient
                  ? loadingConversations
                    ? "Loading your chat..."
                    : "Preparing your HR conversation..."
                  : "Choose a client from the dropdown or inbox to view and reply to messages."}
              </p>
            </div>
          ) : (
            <>
              <header className="client-chat-thread-header">
                <span className="client-chat-avatar large">
                  {getConversationTitle(activeConversation)
                    .charAt(0)
                    .toUpperCase()}
                </span>

                <div className="client-chat-thread-person">
                  <h2>{getConversationTitle(activeConversation)}</h2>
                  <p>
                    {isClient
                      ? "Your HR support team"
                      : presence?.online
                        ? "Client online"
                        : presence?.last_seen_at
                          ? `Last seen ${formatTime(
                              presence.last_seen_at
                            )}`
                          : "Client support conversation"}
                  </p>
                </div>

                {!isClient && (
                  <span
                    className={`client-chat-presence-indicator ${
                      presence?.online ? "online" : ""
                    }`}
                    title={presence?.online ? "Online" : "Offline"}
                  />
                )}
              </header>

              {isHrAdmin && (
                <div className="client-chat-participant-tools">
                  <button
                    type="button"
                    className="client-chat-manage-participants"
                    onClick={() => {
                      const nextOpen = !participantsOpen;
                      setParticipantsOpen(nextOpen);
                      if (nextOpen) loadParticipants(activeConversationId);
                    }}
                  >
                    {participantsOpen ? "Close participants" : "Manage participants"}
                  </button>

                  {participantsOpen && (
                    <section className="client-chat-participant-panel">
                      <div className="client-chat-participant-panel-heading">
                        <div>
                          <h3>Conversation participants</h3>
                          <p>
                            Select staff who should be able to access this client chat.
                          </p>
                        </div>
                      </div>

                      {loadingParticipants ? (
                        <div className="client-chat-participant-loading">
                          Loading eligible staff...
                        </div>
                      ) : eligibleUsers.length === 0 ? (
                        <div className="client-chat-participant-loading">
                          No eligible staff found. Enable client messaging permission for a role first.
                        </div>
                      ) : (
                        <div className="client-chat-participant-list">
                          {eligibleUsers.map((staff) => (
                            <label
                              key={staff.id}
                              className="client-chat-participant-option"
                            >
                              <input
                                type="checkbox"
                                checked={selectedParticipantIds.includes(staff.id)}
                                onChange={(event) => {
                                  setSelectedParticipantIds((current) =>
                                    event.target.checked
                                      ? [...current, staff.id]
                                      : current.filter((id) => id !== staff.id)
                                  );
                                }}
                              />
                              <span className="client-chat-participant-details">
                                <strong>{staff.name}</strong>
                                <small>{staff.email} · {staff.role.replaceAll("_", " ")}</small>
                              </span>
                            </label>
                          ))}
                        </div>
                      )}

                      <div className="client-chat-participant-actions">
                        <button
                          type="button"
                          className="client-chat-participant-cancel"
                          onClick={() => setParticipantsOpen(false)}
                          disabled={savingParticipants}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveParticipants}
                          disabled={loadingParticipants || savingParticipants}
                        >
                          {savingParticipants ? "Saving..." : "Save assignments"}
                        </button>
                      </div>
                    </section>
                  )}
                </div>
              )}

              <div
                className="client-chat-messages"
                ref={messagesContainerRef}
                onScroll={(event) => {
                  const container = event.currentTarget;
                  const distanceFromBottom =
                    container.scrollHeight -
                    container.scrollTop -
                    container.clientHeight;
                
                  shouldAutoScrollRef.current = distanceFromBottom < 100;
                }}
              >
                {loadingMessages ? (
                  <div className="client-chat-empty">
                    Loading messages...
                  </div>
                ) : messages.length === 0 ? (
                  <div className="client-chat-thread-empty">
                    <strong>Start chatting</strong>
                    <p>
                      {isClient
                        ? "Send a message to your HR support team."
                        : "Send a message to this client."}
                    </p>
                  </div>
                ) : (
                  messages.map((message) => (
                    <div
                      key={message.id}
                      className={`client-chat-message-row ${
                        message.is_mine ? "mine" : "theirs"
                      }`}
                    >
                      <div className="client-chat-message">
                        {!message.is_mine && (
                          <span className="client-chat-message-author">
                            {message.sender_name}
                          </span>
                        )}

                        {message.body && <p>{message.body}</p>}

                        {message.attachment && (
                          <a
                            className="client-chat-attachment"
                            href={message.attachment}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <FileText size={18} />
                            <span>Open attachment</span>
                          </a>
                        )}

                        <span className="client-chat-message-time">
                          {formatTime(message.created_at)}
                          {message.is_mine && message.read_at
                            ? " · Read"
                            : ""}
                        </span>
                      </div>
                    </div>
                  ))
                )}

                <div ref={bottomRef} />
              </div>

              <form
                className="client-chat-composer"
                onSubmit={handleSendMessage}
              >
                {selectedFile && (
                  <div className="client-chat-selected-file">
                    <FileText size={18} />
                    <span title={selectedFile.name}>
                      {selectedFile.name}
                    </span>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFile(null);
                        if (fileInputRef.current) {
                          fileInputRef.current.value = "";
                        }
                      }}
                      aria-label="Remove attachment"
                    >
                      <X size={16} />
                    </button>
                  </div>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  hidden
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.csv,.png,.jpg,.jpeg"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) setSelectedFile(file);
                  }}
                />

                <textarea
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (
                      event.key === "Enter" &&
                      !event.shiftKey &&
                      !event.nativeEvent.isComposing
                    ) {
                      event.preventDefault();
                      event.currentTarget.form?.requestSubmit();
                    }
                  }}
                  placeholder="Type a message..."
                  maxLength={5000}
                  rows={2}
                  aria-label="Message"
                />

                <div className="client-chat-composer-footer">
                  <span>{draft.length}/5000</span>

                  <div className="client-chat-composer-actions">
                    <button
                      type="button"
                      className="client-chat-attach-button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={sending}
                    >
                      <Paperclip size={17} />
                      Attach document
                    </button>

                    <button
                      type="submit"
                      disabled={
                        (!draft.trim() && !selectedFile) || sending
                      }
                    >
                      {sending ? "Sending..." : "Send message"}
                      <ArrowUpRight size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
