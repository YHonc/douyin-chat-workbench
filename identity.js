(() => {
  const nativeConversation = ".conversationConversationItemwrapper";
  const nativeName = ".conversationConversationItemtitle";
  const nativeAvatar = ".commonIMAvataravatarContainer";
  const segmenter = new Intl.Segmenter("zh-CN", { granularity: "grapheme" });
  const colors = ["#0089FF", "#2EA36B", "#F5A623", "#7B61FF", "#D9367C", "#14A9E0", "#3B74FF", "#5B6B8C"];
  const namesByConversation = new Map();
  let friendNames = new Map();

  function setFriendNames(names) {
    friendNames = new Map(names);
  }

  function friendName(id) {
    return friendNames.get(id) ?? "";
  }

  function clean(value) {
    return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  }

  function initials(name) {
    const normalized = clean(name);
    const words = normalized.match(/\p{Script=Latin}[\p{Script=Latin}\p{M}'’-]*/gu);
    if (words?.length > 1 && !/\p{Script=Han}/u.test(normalized)) {
      return words.slice(0, 3).map((word) => [...segmenter.segment(word)][0].segment.toUpperCase()).join("");
    }
    const letters = [...segmenter.segment(normalized)]
      .map(({ segment }) => segment)
      .filter((segment) => /[\p{L}\p{N}]/u.test(segment));
    return letters.slice(0, 2).join("").toUpperCase() || "·";
  }

  function readName(node) {
    if (!node) return "";
    return clean([...node.childNodes]
      .filter((child) => {
        const cls = child.classList ? String(child.className || "") : "";
        return !child.classList?.contains("dcw-person-name")
          && !child.classList?.contains("dcw-online-label")
          && !child.classList?.contains("dcw-bot-tag")
          && !child.classList?.contains("commonStreakstreakContainer")
          && !/Online|online|ActiveTag|activeTag|Status|status|Streak|streak/.test(cls);
      })
      .map((child) => child.textContent)
      .join(""));
  }

  function hasVisibleOnlineDot(container) {
    const dot = container?.querySelector(".IMAvatarOnlineactiveDot");
    if (!dot) return false;
    return dot.style.display !== "none" && dot.style.visibility !== "hidden" && dot.style.opacity !== "0";
  }

  function namedProfile(profile) {
    return clean(profile?.remarkName || profile?.remark_name || profile?.nickname);
  }

  function isOwnMessage(row, message) {
    const self = window.userInfoStore?.curLoginUserInfo;
    if (self?.uid != null && message?.sender) return String(self.uid) === String(message.sender);
    if (self?.secUid && message?.secSender) return String(self.secUid) === String(message.secSender);
    return message?.isFromMe === true || Boolean(row.querySelector(".messageMessageBoxisFromMe"));
  }

  function isRobotMessage(message) {
    const ext = message?.ext;
    if (!ext) return false;
    return ext["a:is_from_robot"] === "1"
      || ext["a:is_from_robot"] === 1
      || ext["a:biz"] === "aweme_im_chat_ai"
      || Boolean(ext["a:bot_resp_uids"] || ext["a:robot_ability"]);
  }

  function isConversationPeer(message) {
    const conv = window.conversationStore?.conversationMap?.get?.(message?.conversationId)
      ?? window.conversationStore?.curConversation;
    if (!conv || conv.type !== 1) return false;
    if (conv.toParticipantUserId != null && message?.sender != null) {
      return String(conv.toParticipantUserId) === String(message.sender);
    }
    if (conv.toParticipantSecUserId && message?.secSender) {
      return String(conv.toParticipantSecUserId) === String(message.secSender);
    }
    return true;
  }

  function senderName(row, message) {
    const store = window.userInfoStore;
    if (isOwnMessage(row, message)) return namedProfile(store?.curLoginUserInfo) || "我";
    const robot = isRobotMessage(message);
    if (!robot && isConversationPeer(message)) {
      const localName = friendName(message?.conversationId);
      if (localName) return localName;
    }
    const shown = readName(row.querySelector(".MessageBoxMessageTitleavatarName"));
    const cached = store?.usersInfoMap?.get?.(message?.sender);
    const alternate = message?.secSender ? store?.getUserBySecUid?.(message.secSender) : null;
    return shown || namedProfile(cached) || namedProfile(alternate) || (robot ? "小火人" : "成员");
  }

  function fiberProp(node, key) {
    const reactKey = Object.getOwnPropertyNames(node).find((name) => name.startsWith("__reactFiber$"));
    for (let fiber = reactKey ? node[reactKey] : null, depth = 0; fiber && depth < 10; fiber = fiber.return, depth++) {
      const value = fiber.memoizedProps?.[key];
      if (value && typeof value === "object") return value;
    }
    return null;
  }

  function putText(node, value) {
    if (node.textContent !== value) node.textContent = value;
  }

  function setAttr(node, key, value) {
    if (node.getAttribute(key) !== value) node.setAttribute(key, value);
  }

  function tag(className) {
    const span = document.createElement("span");
    span.className = className;
    return span;
  }

  function writeAvatar(node, name) {
    const short = initials(name);
    const color = [...name].reduce((sum, character) => (sum + character.codePointAt(0)) % colors.length, 0);
    putText(node, short);
    setAttr(node, "title", name);
    setAttr(node, "aria-label", name);
    setAttr(node, "role", "img");
    if (node.style.getPropertyValue("--dcw-avatar-color") !== colors[color]) {
      node.style.setProperty("--dcw-avatar-color", colors[color]);
    }
  }

  function renderAvatar(host, name) {
    if (!host) return;
    let avatar = host.querySelector(":scope > .dcw-name-avatar");
    if (!avatar) {
      avatar = tag("dcw-name-avatar");
      host.append(avatar);
    }
    writeAvatar(avatar, name);
  }

  function renderName(host, name, shortNames) {
    if (!host || !name) return;
    let label = host.querySelector(":scope > .dcw-person-name");
    if (!label) {
      label = tag("dcw-person-name");
      host.append(label);
    }
    setAttr(label, "title", name);
    putText(label, shortNames ? initials(name) : name);
  }

  function renderOnline(host, knownOnline) {
    if (!host) return;
    const previous = host.querySelector(":scope > .dcw-online-label");
    if (!knownOnline) {
      previous?.remove();
      return;
    }
    if (previous) return;
    const status = tag("dcw-online-label");
    status.textContent = "在线";
    host.append(status);
  }

  function getUnread(conversation) {
    const count = conversation?.unreadCount;
    return Number.isSafeInteger(count) && count > 0 ? count : 0;
  }

  function formatCount(count) {
    return count > 99 ? "99+" : String(count);
  }

  function recordName(model) {
    const peer = model?.toParticipantSecUserId;
    return friendName(model?.id)
      || namesByConversation.get(model?.id)
      || clean(model?.coreInfo?.name)
      || namedProfile(peer ? window.userInfoStore?.getUserBySecUid?.(peer) : null)
      || "会话";
  }

  function renderBadge(row, count) {
    const host = row.querySelector(".ConversationItemTagNextToTitleleft") ?? row;
    const badge = host.querySelector(":scope > .dcw-unread-badge");
    if (!count) {
      badge?.remove();
      return;
    }
    const result = badge ?? tag("dcw-unread-badge");
    if (!badge) host.append(result);
    putText(result, formatCount(count));
    setAttr(result, "aria-label", count + " 条未读消息");
  }

  function renderBotTag(host, isRobot) {
    if (!host) return;
    const prev = host.querySelector(":scope > .dcw-bot-tag");
    if (!isRobot) {
      prev?.remove();
      return;
    }
    if (!prev) {
      const badge = tag("dcw-bot-tag");
      badge.textContent = "机器人";
      host.append(badge);
    }
  }

  function renderPersonRow(row, message, shortNames) {
    const avatar = row.querySelector(".messageMessageBoxcontentBox " + nativeAvatar);
    const label = row.querySelector(".MessageBoxMessageTitleavatarName");
    const column = row.querySelector(".MessageBoxContentcolumnBox");
    const generated = column?.querySelector(":scope > .dcw-generated-sender");
    const robot = isRobotMessage(message);
    if (avatar || label) {
      const name = senderName(row, message);
      renderAvatar(avatar, name);
      renderName(label, name, !robot && shortNames);
      if (label) renderBotTag(label, robot);
      if (avatar && column && !label && !isOwnMessage(row, message)) {
        const sender = generated ?? tag("dcw-generated-sender");
        if (!generated) column.prepend(sender);
        let textNode = sender.querySelector(":scope > .dcw-generated-sender-name");
        if (!textNode) {
          sender.textContent = "";
          textNode = tag("dcw-generated-sender-name");
          sender.append(textNode);
        }
        putText(textNode, !robot && shortNames ? initials(name) : name);
        setAttr(textNode, "title", name);
        renderBotTag(sender, robot);
      } else {
        generated?.remove();
      }
    } else {
      generated?.remove();
    }
    const author = row.querySelector(".MessageItemShareAwemeauthorContainer, .BulletBulletVideoauthorContainer");
    const authorName = author?.querySelector(".MessageItemShareAwemeauthorName, .BulletBulletVideoauthorName");
    const creator = readName(authorName);
    if (creator) {
      renderAvatar(author, creator);
      renderName(authorName, creator, shortNames);
    }
    renderReactionNames(row, message, shortNames);
    renderReplyQuoteNames(row, message, shortNames);
  }

  function collectPeerNames(conv) {
    const peerNames = new Set();
    if (!conv || conv.type !== 1) return peerNames;
    const orig = namesByConversation.get(conv.id);
    if (orig) peerNames.add(orig);
    const peerUid = conv.toParticipantUserId != null ? String(conv.toParticipantUserId) : "";
    const peerCached = peerUid ? window.userInfoStore?.usersInfoMap?.get?.(peerUid) : null;
    const peerSec = conv.toParticipantSecUserId
      ? window.userInfoStore?.getUserBySecUid?.(conv.toParticipantSecUserId)
      : null;
    for (const p of [peerCached, peerSec]) {
      if (!p) continue;
      for (const n of [p.remarkName, p.remark_name, p.nickname]) {
        const c = clean(n);
        if (c) peerNames.add(c);
      }
    }
    return peerNames;
  }

  function renderReplyQuoteNames(row, message, shortNames) {
    const refBox = row.querySelector(".MessageBoxRefContainerrefTextContainer");
    if (!refBox) return;
    const convId = message?.conversationId || window.conversationStore?.curConversationId || "";
    const conv = window.conversationStore?.conversationMap?.get?.(convId)
      ?? window.conversationStore?.curConversation;
    if (!conv || conv.type !== 1) return;
    const localFriend = friendName(conv.id);
    if (!localFriend) return;
    const peerNames = [...collectPeerNames(conv)].filter((n) => n && n !== localFriend);
    if (!peerNames.length) return;
    peerNames.sort((a, b) => b.length - a.length);
    const displayName = shortNames ? initials(localFriend) : localFriend;

    const walker = document.createTreeWalker(refBox, NodeFilter.SHOW_TEXT);
    let firstText = null;
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (n.nodeValue && n.nodeValue.trim().length > 0) {
        firstText = n;
        break;
      }
    }
    if (!firstText) return;
    const rawVal = firstText.nodeValue;
    const leadMatch = rawVal.match(/^(\s*)(.*)$/s);
    const lead = leadMatch ? leadMatch[1] : "";
    const body = leadMatch ? leadMatch[2] : rawVal;
    for (const peer of peerNames) {
      for (const colon of ["：", ":"]) {
        const prefix = peer + colon;
        if (body.startsWith(prefix)) {
          const nextVal = lead + displayName + colon + body.slice(prefix.length);
          if (firstText.nodeValue !== nextVal) firstText.nodeValue = nextVal;
          const parent = firstText.parentElement;
          const title = parent?.getAttribute?.("title");
          if (title && title.startsWith(prefix)) {
            parent.setAttribute("title", localFriend + colon + title.slice(prefix.length));
          }
          return;
        }
      }
    }
  }

  function renderReactionNames(row, message, shortNames) {
    const items = row.querySelectorAll(".ContentBottomEmojiReplynameContent");
    if (!items.length) return;
    const convId = message?.conversationId || window.conversationStore?.curConversationId || "";
    const conv = window.conversationStore?.conversationMap?.get?.(convId)
      ?? window.conversationStore?.curConversation;
    const localFriend = conv?.type === 1 ? friendName(conv.id) : "";
    const peerUid = conv?.type === 1 && conv.toParticipantUserId != null ? String(conv.toParticipantUserId) : "";
    const self = window.userInfoStore?.curLoginUserInfo;
    const selfName = namedProfile(self);
    const peerNames = collectPeerNames(conv);
    let peerReacted = false;
    if (peerUid && message?.property && typeof message.property === "object") {
      for (const list of Object.values(message.property)) {
        if (Array.isArray(list) && list.some((entry) => String(entry?.userId ?? "") === peerUid)) {
          peerReacted = true;
          break;
        }
      }
    }
    for (const node of items) {
      const raw = readName(node);
      if (!raw) continue;
      let target = raw;
      if (localFriend && (peerNames.has(raw) || (peerReacted && raw !== selfName))) {
        target = localFriend;
      }
      renderName(node, target, shortNames);
    }
  }

  function refresh(root, shortNames) {
    for (const row of root.querySelectorAll(nativeConversation)) {
      const model = fiberProp(row, "conversation");
      const title = row.querySelector(nativeName);
      const originalName = readName(title);
      if (model?.id && originalName) namesByConversation.set(model.id, originalName);
      const name = friendName(model?.id) || originalName || recordName(model);
      renderName(title, name, shortNames);
      renderOnline(title, model?.type === 1 && hasVisibleOnlineDot(row));
      setAttr(row, "data-dcw-chat-type", model?.type === 2 ? "group" : "direct");
      renderAvatar(row.querySelector(nativeAvatar)
        ?? row.querySelector(".conversationConversationItemrowArea1"), name);
      const count = getUnread(model);
      row.toggleAttribute("data-dcw-has-unread", count > 0);
      renderBadge(row, count);
    }
    const header = root.querySelector(".RightPanelHeaderuser");
    const title = header?.querySelector(".RightPanelHeadertitle");
    const current = window.conversationStore?.curConversation;
    let activeDisplayName = "";
    if (title) {
      const name = friendName(current?.id) || (current?.id && namesByConversation.get(current.id))
        || clean(current?.coreInfo?.name) || readName(title) || "会话";
      activeDisplayName = shortNames ? initials(name) : name;
      setAttr(header, "data-dcw-chat-type", current?.type === 2 ? "group" : "direct");
      renderName(title, name, shortNames);
      const nativeHost = header.querySelector(nativeAvatar);
      if (nativeHost) header.querySelector(":scope > .dcw-name-avatar")?.remove();
      renderAvatar(nativeHost ?? header, name);
      const descText = clean(header.querySelector(".RightPanelHeaderdescription")?.textContent || "");
      const headerShowsOnline = descText === "在线" || descText === "当前在线";
      renderOnline(title, current?.type === 1 && !headerShowsOnline && hasVisibleOnlineDot(header));
    }
    const modalReceiver = document.querySelector(".MsgInputSendFileModalreceiver");
    if (modalReceiver && activeDisplayName) {
      const targetText = "发送给 " + activeDisplayName;
      if (clean(modalReceiver.textContent) !== targetText) {
        modalReceiver.textContent = targetText;
      }
    }
    renderAvatar(root.querySelector(".dcw-current-user"), namedProfile(window.userInfoStore?.curLoginUserInfo) || "我");
  }

  function conversations(mode) {
    const store = window.conversationStore;
    const ids = store?.displayConversationIdList;
    if (!Array.isArray(ids)) return [];
    return ids.map((id) => {
      const model = store.conversationMap?.get?.(id);
      return { model, name: recordName(model), count: getUnread(model) };
    }).filter(({ model, count }) => {
      if (!model) return false;
      if (mode === "unread") return count > 0;
      if (mode === "pinned") return Number(model.settingInfo?.stickTop) > 0;
      if (mode === "direct") return model.type === 1;
      if (mode === "group") return model.type === 2;
      return true;
    });
  }

  function select(model) {
    const store = window.conversationStore;
    if (model?.id && typeof store?.setCurConversation === "function") {
      void store.setCurConversation(model);
    }
  }

  globalThis.__douyinChatWorkspaceIdentity = {
    initials, formatCount, renderPersonRow, refresh, conversations, writeAvatar, select, fiberProp, readName,
    setFriendNames, friendName,
  };
})();
