import { useCallback, useEffect, useRef, useState } from "react";
import { Mail, Paperclip } from "lucide-react";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import "./ProjectChat.css";

function formatTime(value) {
  return new Date(value).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function ProjectChat() {
  const { user } = useAuth();

  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [file, setFile] = useState(null);
  const [loadingChats, setLoadingChats] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const messagesContainerRef = useRef(null);
  const bottomRef = useRef(null);
  const fileRef = useRef(null);

  // Scroll management
  const shouldAutoScrollRef = useRef(true);
  const previousMessageCountRef = useRef(0);
  const currentConversationRef = useRef(null);
  const initialLoadRef = useRef(true);
  const messagesRequestRef = useRef(0);
  const conversationsRequestRef = useRef(0);
  const sendingRef = useRef(false);

  const activeChat = conversations.find(
    (chat) => chat.id === activeId
  );

  /*
   * Determine whether the user is close enough to the bottom
   * that incoming messages should keep the view pinned there.
   */
  const handleMessagesScroll = useCallback(() => {
    const container = messagesContainerRef.current;

    if (!container) return;

    const distanceFromBottom =
      container.scrollHeight -
      container.scrollTop -
      container.clientHeight;

    shouldAutoScrollRef.current = distanceFromBottom < 100;
  }, []);

  /*
   * Scroll only when explicitly appropriate.
   * "auto" avoids a visible animated jump on initial load.
   */
  const scrollToBottom = useCallback((behavior = "auto") => {
    bottomRef.current?.scrollIntoView({
      behavior,
      block: "end",
    });
  }, []);

  const loadConversations = useCallback(async () => {
    const requestId = ++conversationsRequestRef.current;

    try {
      const response = await api.get(
        "project-chat/conversations/"
      );

      // Ignore an older response if a newer request has started.
      if (requestId !== conversationsRequestRef.current) return;

      const data = response.data;
      setConversations(data);

      setActiveId((current) => {
        if (current && data.some((chat) => chat.id === current)) {
          return current;
        }

        return data[0]?.id ?? null;
      });
    } catch (err) {
      if (requestId === conversationsRequestRef.current) {
        setError(
          err.response?.data?.detail ||
            "Couldn't load project chats. Please try again."
        );
      }
    } finally {
      if (requestId === conversationsRequestRef.current) {
        setLoadingChats(false);
      }
    }
  }, []);

  const loadMessages = useCallback(
    async (conversationId, { force = false } = {}) => {
      if (!conversationId) {
        setMessages([]);
        setLoadingMessages(false);
        previousMessageCountRef.current = 0;
        initialLoadRef.current = true;
        currentConversationRef.current = null;
        return;
      }

      // Don't start another request while sending a message.
      if (sendingRef.current && !force) return;

      const isNewConversation =
        currentConversationRef.current !== conversationId;

      if (isNewConversation) {
        currentConversationRef.current = conversationId;
        previousMessageCountRef.current = 0;
        initialLoadRef.current = true;
        shouldAutoScrollRef.current = true;
        setMessages([]);
      }

      const requestId = ++messagesRequestRef.current;

      if (isNewConversation || messages.length === 0) {
        setLoadingMessages(true);
      }

      try {
        const response = await api.get(
          `project-chat/conversations/${conversationId}/messages/`
        );

        // Ignore stale responses from previously selected chats.
        if (
          requestId !== messagesRequestRef.current ||
          currentConversationRef.current !== conversationId
        ) {
          return;
        }

        setMessages(response.data);

        // Mark messages as read without blocking message rendering.
        api
          .post(
            `project-chat/conversations/${conversationId}/read/`
          )
          .catch((err) => {
            console.error("Mark project messages read error:", err);
          });
      } catch (err) {
        if (
          requestId === messagesRequestRef.current &&
          currentConversationRef.current === conversationId
        ) {
          setError(
            err.response?.data?.detail ||
              "Couldn't load messages for this conversation."
          );
        }
      } finally {
        if (requestId === messagesRequestRef.current) {
          setLoadingMessages(false);
        }
      }
    },
    [messages.length]
  );

  // Load the project list once.
  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  // Load messages when the selected project changes.
  useEffect(() => {
    if (activeId == null) {
      currentConversationRef.current = null;
      previousMessageCountRef.current = 0;
      initialLoadRef.current = true;
      setMessages([]);
      setLoadingMessages(false);
      return;
    }

    loadMessages(activeId);
  }, [activeId, loadMessages]);

  /*
   * Conditional auto-scroll:
   * - First load of a conversation: scroll to the bottom.
   * - New messages while already near the bottom: stay at the bottom.
   * - User has scrolled up: preserve their reading position.
   * - Same number of messages after polling: don't scroll.
   */
  useEffect(() => {
    const messageCount = messages.length;
    const previousCount = previousMessageCountRef.current;

    const isInitialLoad = initialLoadRef.current;
    const hasNewMessages = messageCount > previousCount;

    if (isInitialLoad && !loadingMessages) {
      scrollToBottom("auto");
      initialLoadRef.current = false;
    } else if (
      hasNewMessages &&
      shouldAutoScrollRef.current
    ) {
      scrollToBottom("smooth");
    }

    previousMessageCountRef.current = messageCount;
  }, [messages, loadingMessages, scrollToBottom]);

  // Refresh messages periodically without forcing the scroll position.
  useEffect(() => {
    if (!activeId) return undefined;

    const conversationId = activeId;

    const interval = setInterval(() => {
      loadMessages(conversationId);
      loadConversations();
    }, 10000);

    return () => clearInterval(interval);
  }, [activeId, loadMessages, loadConversations]);

  const handleSend = async (event) => {
    event.preventDefault();

    if (
      (!draft.trim() && !file) ||
      sending ||
      !activeId
    ) {
      return;
    }

    const conversationId = activeId;

    sendingRef.current = true;
    setSending(true);
    setError("");

    try {
      const formData = new FormData();

      if (draft.trim()) {
        formData.append("body", draft.trim());
      }

      if (file) {
        formData.append("attachment", file);
      }

      const response = await api.post(
        `project-chat/conversations/${conversationId}/messages/`,
        formData
      );

      // Don't insert a message into a different conversation.
      if (currentConversationRef.current === conversationId) {
        shouldAutoScrollRef.current = true;

        setMessages((current) => {
          // Avoid adding a duplicate if the refresh already fetched it.
          if (
            current.some((message) => message.id === response.data.id)
          ) {
            return current;
          }

          return [...current, response.data];
        });
      }

      setDraft("");
      setFile(null);

      if (fileRef.current) {
        fileRef.current.value = "";
      }

      await loadConversations();
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Couldn't send your message. Please try again."
      );
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  if (user?.role === "CLIENT") {
    return (
      <div className="project-chat-page">
        Internal project chat is only available to team members.
      </div>
    );
  }

  return (
    <div className="project-chat-page">
      <div className="project-chat-heading">
        <div>
          <span className="project-chat-eyebrow">
            TEAM COLLABORATION
          </span>
          <h2>Project Chat</h2>
          <p>Keep project conversations in one place.</p>
        </div>

        <button
          type="button"
          className="project-chat-refresh"
          onClick={() => {
            setError("");
            loadConversations();

            if (activeId) {
              loadMessages(activeId);
            }
          }}
        >
          Refresh
        </button>
      </div>

      {error && (
        <div className="project-chat-error" role="alert">
          {error}
        </div>
      )}

      <div className="project-chat-workspace">
        <aside className="project-chat-list">
          <div className="project-chat-list-header">
            <strong>Your projects</strong>
            <span>{conversations.length}</span>
          </div>

          {loadingChats ? (
            <p className="project-chat-empty">
              Loading conversations...
            </p>
          ) : conversations.length === 0 ? (
            <p className="project-chat-empty">
              No project chats yet. A chat appears when you're added
              to a project's team.
            </p>
          ) : (
            conversations.map((chat) => (
              <button
                type="button"
                key={chat.id}
                className={`project-chat-conversation ${
                  activeId === chat.id ? "active" : ""
                }`}
                onClick={() => setActiveId(chat.id)}
              >
                <span className="project-chat-avatar">
                  {(chat.project_name || "P")
                    .charAt(0)
                    .toUpperCase()}
                </span>

                <span className="project-chat-conversation-copy">
                  <strong>{chat.project_name}</strong>

                  <small>
                    {chat.last_message?.body ||
                      (chat.last_message?.attachment
                        ? "Attachment"
                        : "No messages yet")}
                  </small>
                </span>
              </button>
            ))
          )}
        </aside>

        <section className="project-chat-panel">
          {!activeChat ? (
            <div className="project-chat-welcome">
              <div className="project-chat-welcome-icon"><Mail size={22} aria-hidden="true" /></div>
              <h3>Select a project</h3>
              <p>Choose a conversation to view messages.</p>
            </div>
          ) : (
            <>
              <header className="project-chat-panel-header">
                <div>
                  <h3>{activeChat.project_name}</h3>

                  <p>
                    {activeChat.project_code
                      ? `Project ${activeChat.project_code} · `
                      : ""}
                    {activeChat.participants?.length || 0} participants
                  </p>
                </div>
              </header>

              <div className="project-chat-participants">
                {activeChat.participants?.map((participant) => (
                  <span key={participant.id}>
                    {participant.name}
                  </span>
                ))}
              </div>

              <div
                className="project-chat-messages"
                ref={messagesContainerRef}
                onScroll={handleMessagesScroll}
              >
                {loadingMessages ? (
                  <p className="project-chat-empty">
                    Loading messages...
                  </p>
                ) : messages.length === 0 ? (
                  <div className="project-chat-welcome">
                    <h3>Start the conversation</h3>
                    <p>
                      Send the first message to your project team.
                    </p>
                  </div>
                ) : (
                  messages.map((message) => (
                    <article
                      key={message.id}
                      className={`project-chat-message ${
                        message.is_mine ? "mine" : ""
                      }`}
                    >
                      <div className="project-chat-message-meta">
                        <strong>
                          {message.is_mine
                            ? "You"
                            : message.sender_name}
                        </strong>

                        <time>
                          {formatTime(message.created_at)}
                        </time>
                      </div>

                      {message.body && (
                        <p className="project-chat-message-body">
                          {message.body}
                        </p>
                      )}

                      {message.attachment_url && (
                        <a
                          className="project-chat-attachment"
                          href={message.attachment_url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <Paperclip size={14} aria-hidden="true" />{" "}
                          {message.attachment?.split("/").pop() ||
                            "Open attachment"}
                        </a>
                      )}

                      {message.read_at && (
                        <small className="project-chat-read">
                          Read {formatTime(message.read_at)}
                        </small>
                      )}
                    </article>
                  ))
                )}

                <div ref={bottomRef} />
              </div>

              <form
                className="project-chat-compose"
                onSubmit={handleSend}
              >
                {file && (
                  <div className="project-chat-file-preview">
                    <span><Paperclip size={14} aria-hidden="true" /> {file.name}</span>

                    <button
                      type="button"
                      onClick={() => {
                        setFile(null);

                        if (fileRef.current) {
                          fileRef.current.value = "";
                        }
                      }}
                      aria-label="Remove attachment"
                    >
                      Remove
                    </button>
                  </div>
                )}

                <div className="project-chat-compose-row">
                  <label
                    className="project-chat-attach"
                    title="Attach a file"
                  >
                    <span aria-hidden="true">＋</span>

                    <input
                      ref={fileRef}
                      type="file"
                      onChange={(event) =>
                        setFile(event.target.files?.[0] || null)
                      }
                    />
                  </label>

                  <textarea
                    value={draft}
                    onChange={(event) =>
                      setDraft(event.target.value)
                    }
                    placeholder={`Message ${activeChat.project_name}...`}
                    rows={1}
                    maxLength={5000}
                    aria-label="Message"
                  />

                  <button
                    className="project-chat-send"
                    type="submit"
                    disabled={
                      sending || (!draft.trim() && !file)
                    }
                  >
                    {sending ? "Sending..." : "Send"}
                  </button>
                </div>

                <small>
                  Messages up to 5,000 characters · Files up to 10 MB
                </small>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

export default ProjectChat;