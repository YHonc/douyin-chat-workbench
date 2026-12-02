(() => {
  if (location.pathname !== "/chat" && location.pathname !== "/chat/") return;

  const rootSelector = ".componentsEntrywrapper.imContainer";
  const rowSelector = ".messageMessageBoxmessageBox";
  const identity = globalThis.__douyinChatWorkspaceIdentity;
  const settings = {
    enabled: false, videoCards: true, imageTexts: true, previewMedia: true, autoVoiceText: true, decoyChats: true, textStickers: true, previewStickers: true, shortNames: false,
  };
  const labels = {
    videoCards: "视频使用简洁卡片",
    imageTexts: "图片和图集使用文字",
    previewMedia: "点击图集/视频预览 2 秒",
    autoVoiceText: "语音自动转文字",
    decoyChats: "伪装工作对话（按 Esc 切入）",
    textStickers: "表情包使用文字",
    previewStickers: "点击表情包预览 3 秒",
    shortNames: "昵称使用缩写",
  };
  const shortTime = new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  });
  const fullTime = new Intl.DateTimeFormat("zh-CN", {
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  });
  let pendingFrame = 0;
  let conversationMode = "all";
  const conversationModes = [
    ["all", "全部"], ["unread", "未读"], ["pinned", "置顶"], ["direct", "单聊"], ["group", "群聊"],
  ];
  const listVersions = new WeakMap();
  const stickerStates = new WeakMap();
  const maxReadIndexByConv = new Map();
  const autoAsrAttempted = new Set();
  const stickerPreviewMs = 3000;
  const mediaPreviewMs = 2000;
  let activeSticker = null;
  let mediaPreviewTimer = 0;
  let activeMediaPreview = null;
  let autoAsrBusy = false;
  let activeDecoyId = null;
  const originalDocTitle = document.title;
  const DECOY_CHATS = [
    {
      id: "doc-helper",
      title: "文档助手",
      tag: "机器人",
      avatarText: "文",
      avatarColor: "#14A9E0",
      shape: "group",
      time: "刚刚",
      preview: "文档助手：「Q4 项目资料汇编.docx」已更新",
      timeDivider: "今天 09:30",
      kind: "doc",
      docTitle: "Q4 项目资料汇编.docx",
      docMeta: "只读 · 1,280 字 · 共 3 节",
      docSections: [
        ["1. 背景与目标", "为提升跨部门需求交付效率，本季度统一梳理核心接口规范、排期验收标准与数据指标口径，确保需求评审与上线节奏保持一致。"],
        ["2. 本周核心里程碑", "已完成 3 个核心模块联调与灰度验证，剩余 2 项边界回归用例预计周四 18:00 前闭环。"],
      ],
    },
    {
      id: "q4-sprint",
      title: "季度目标冲刺群",
      tag: "全员",
      avatarText: "考",
      avatarColor: "#0089FF",
      shape: "direct",
      time: "刚刚",
      preview: "考勤助手：请于今日 18:00 前完成周报同步",
      timeDivider: "今天 10:15",
      kind: "chat",
      messages: [
        { from: "考勤助手", tag: "机器人", avatar: "考", color: "#0089FF", text: "【提醒】Q4 阶段目标进度表已开放填报，请各位同事于今日 18:00 前更新负责模块的完成度与风险项。" },
        { from: "张伟", avatar: "张", color: "#2EA36B", text: "订单列表接口的分页参数超时问题已定位，下午发一版热修到测试环境。" },
        { me: true, text: "收到，我这边把验收用例和数据核对表同步一下，15:00 前发群里。" },
      ],
    },
    {
      id: "weekly-sync",
      title: "项目周会",
      tag: "内部群",
      avatarText: "周",
      avatarColor: "#2EA36B",
      shape: "direct",
      time: "10:30",
      preview: "会议纪要：本周迭代完成率 92%",
      timeDivider: "今天 10:30",
      kind: "chat",
      messages: [
        { from: "会议纪要", tag: "机器人", avatar: "周", color: "#2EA36B", text: "本周迭代总计 25 项需求，已完成 23 项（完成率 92%），2 项跨端联调任务顺延至下周二封版。" },
        { from: "李雪", avatar: "李", color: "#7B61FF", text: "PRD V3.2 已更新到第 4 版，重点补充了异常兜底提示和权限边界，麻烦大家下午前过一下。" },
        { me: true, text: "好的，正在对照文档核对字段。" },
      ],
    },
  ];
  let sendMode = "enter";
  try {
    if (localStorage.getItem("dcw_send_mode") === "ctrl_enter") sendMode = "ctrl_enter";
  } catch {}

  const element = (tag, className, text) => {
    const node = document.createElement(tag);
    node.className = className;
    if (text) node.textContent = text;
    return node;
  };

  function setText(node, text) {
    if (node.textContent !== text) node.textContent = text;
  }

  function setAttribute(node, name, value) {
    if (node.getAttribute(name) !== value) node.setAttribute(name, value);
  }

  function save(name, value) {
    settings[name] = value;
    schedule();
    document.dispatchEvent(new CustomEvent("dcw:save-preference", {
      detail: JSON.stringify({ name, value }),
    }));
  }

  function createSvg(paths, size = 20) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.75");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    for (const [tag, attrs] of paths) {
      const node = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
      svg.append(node);
    }
    return svg;
  }

  function createRailItem(className, label, iconPaths, onClick) {
    const btn = element("button", "dcw-rail-button" + (className ? " " + className : ""));
    btn.type = "button";
    btn.append(createSvg(iconPaths, 20), element("span", "dcw-rail-label", label));
    if (onClick) btn.addEventListener("click", onClick);
    return btn;
  }

  function closeSearch(root) {
    root.querySelector(".searchSearchInputsearch_cancel")?.click();
    root.removeAttribute("data-dcw-searching");
  }

  function bindSearchLifecycle(root) {
    const header = root.querySelector(".LeftPanelHeaderheader");
    if (header && !header.dataset.dcwCancelBound) {
      header.dataset.dcwCancelBound = "1";
      header.addEventListener("click", (event) => {
        if (event.target?.closest?.(".searchSearchInputsearch_cancel")) {
          root.removeAttribute("data-dcw-searching");
        }
      });
    }
    const input = root.querySelector(".LeftPanelHeadersearch input");
    if (!input || input.dataset.dcwSearchBound) return;
    input.dataset.dcwSearchBound = "1";
    const sync = () => {
      if (input.value.trim()) root.setAttribute("data-dcw-searching", "");
    };
    input.addEventListener("input", sync);
    input.addEventListener("blur", () => {
      window.setTimeout(() => {
        if (!input.value.trim() && !root.querySelector(".LeftPanelHeaderheader")?.contains(document.activeElement)) {
          closeSearch(root);
        }
      }, 180);
    });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !input.value.trim()) {
        closeSearch(root);
        input.blur();
      }
    });
  }

  function openSearch(root) {
    conversationMode = "all";
    root.setAttribute("data-dcw-searching", "");
    schedule();
    bindSearchLifecycle(root);
    const input = root.querySelector(".LeftPanelHeadersearch input");
    if (input) {
      input.focus();
      input.select?.();
    }
  }

  function createToolbar(root) {
    const rail = element("nav", "dcw-rail");
    rail.setAttribute("aria-label", "导航栏");

    const avatarWrap = element("div", "dcw-rail-avatar-wrap");
    avatarWrap.append(element("div", "dcw-current-user"), element("span", "dcw-rail-online-dot"));
    rail.append(avatarWrap);

    const clickReset = () => {
      exitDecoy(root);
      closeSearch(root);
      conversationMode = "all";
      schedule();
    };
    const navDefs = [
      ["dcw-inbox", "消息", [["path", { d: "M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" }]], clickReset],
      ["dcw-rail-deco", "文档", [["path", { d: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" }], ["polyline", { points: "14 2 14 8 20 8" }], ["line", { x1: "8", y1: "13", x2: "16", y2: "13" }], ["line", { x1: "8", y1: "17", x2: "13", y2: "17" }]], null],
      ["dcw-rail-deco", "工作台", [["rect", { x: "3", y: "3", width: "7", height: "7", rx: "1.5" }], ["rect", { x: "14", y: "3", width: "7", height: "7", rx: "1.5" }], ["rect", { x: "3", y: "14", width: "7", height: "7", rx: "1.5" }], ["rect", { x: "14", y: "14", width: "7", height: "7", rx: "1.5" }]], null],
      ["dcw-rail-deco", "日程", [["rect", { x: "3", y: "4", width: "18", height: "18", rx: "2" }], ["line", { x1: "16", y1: "2", x2: "16", y2: "6" }], ["line", { x1: "8", y1: "2", x2: "8", y2: "6" }], ["line", { x1: "3", y1: "10", x2: "21", y2: "10" }]], null],
      ["dcw-rail-deco", "会议", [["polygon", { points: "23 7 16 12 23 17 23 7" }], ["rect", { x: "1", y: "5", width: "15", height: "14", rx: "2" }]], null],
      ["dcw-rail-deco", "通讯录", [["path", { d: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" }], ["circle", { cx: "9", cy: "7", r: "4" }], ["path", { d: "M23 21v-2a4 4 0 0 0-3-3.87" }], ["path", { d: "M16 3.13a4 4 0 0 1 0 7.75" }]], null],
      ["dcw-rail-deco", "AI 助理", [["path", { d: "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" }], ["path", { d: "M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z" }]], null],
      ["dcw-rail-deco", "更多", [["circle", { cx: "5", cy: "12", r: "1.5" }], ["circle", { cx: "12", cy: "12", r: "1.5" }], ["circle", { cx: "19", cy: "12", r: "1.5" }]], null],
    ];
    for (const [cls, label, paths, handler] of navDefs) {
      rail.append(createRailItem(cls, label, paths, handler));
    }

    const original = createRailItem(
      "dcw-rail-original",
      "恢复",
      [["path", { d: "M3 7v6h6" }], ["path", { d: "M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" }]],
      () => save("enabled", false),
    );
    original.title = "恢复抖音原样";
    rail.append(original);

    const bar = element("div", "dcw-topbar");
    const brand = element("div", "dcw-brand");
    brand.append(element("span", "dcw-brand-name", "聊天工作台"));

    const search = element("button", "dcw-top-search");
    search.type = "button";
    search.append(
      createSvg([["circle", { cx: "11", cy: "11", r: "7" }], ["line", { x1: "20", y1: "20", x2: "16.65", y2: "16.65" }]], 14),
      element("span", "dcw-top-search-text", "搜索 (Ctrl+Shift+F)"),
    );
    search.addEventListener("click", () => openSearch(root));

    const actions = element("div", "dcw-top-actions");
    const createGroup = element("button", "dcw-top-icon-btn");
    createGroup.type = "button";
    createGroup.title = "发起群聊";
    createGroup.setAttribute("aria-label", "发起群聊");
    createGroup.append(createSvg([["line", { x1: "12", y1: "5", x2: "12", y2: "19" }], ["line", { x1: "5", y1: "12", x2: "19", y2: "12" }]], 16));
    createGroup.addEventListener("click", () => {
      root.querySelector(".GroupMangerCreateGroupcreate")?.click();
    });

    const open = element("button", "dcw-settings-button");
    open.type = "button";
    open.setAttribute("aria-expanded", "false");
    open.setAttribute("aria-controls", "dcw-settings");
    open.title = "显示设置";
    open.append(
      createSvg([["circle", { cx: "12", cy: "12", r: "3" }], ["path", { d: "M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" }]], 15),
      element("span", "", "设置"),
    );

    const panel = element("section", "dcw-settings");
    panel.id = "dcw-settings";
    panel.hidden = true;
    panel.setAttribute("aria-label", "显示设置");
    panel.append(element("h2", "dcw-settings-title", "显示设置"));
    for (const [name, label] of Object.entries(labels)) {
      const row = element("label", "dcw-setting");
      const input = element("input", "dcw-switch");
      input.type = "checkbox";
      input.dataset.dcwOption = name;
      input.checked = settings[name];
      input.addEventListener("change", () => save(name, input.checked));
      row.append(element("span", "dcw-setting-label", label), input);
      panel.append(row);
    }
    const restore = element("button", "dcw-restore", "恢复抖音原样");
    restore.type = "button";
    panel.append(restore);
    const togglePanel = (show) => {
      panel.hidden = !show;
      open.setAttribute("aria-expanded", String(show));
    };
    open.addEventListener("click", () => togglePanel(panel.hidden));
    restore.addEventListener("click", () => {
      togglePanel(false);
      save("enabled", false);
    });
    bar.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !panel.hidden) {
        event.stopPropagation();
        togglePanel(false);
        open.focus();
      }
    });
    actions.append(createGroup, open);
    bar.append(brand, search, actions, panel);
    root.append(rail, bar);
    return bar;
  }

  function renderFriendEditor(root) {
    const header = root.querySelector(".RightPanelHeadertitleBarContainer");
    const model = window.conversationStore?.curConversation;
    const id = model?.type === 1 && typeof model.id === "string" ? model.id : null;
    let button = root.querySelector(".dcw-editor-trigger");
    let form = root.querySelector(".dcw-friend-form");
    if (!header || !id) {
      button?.remove();
      form?.remove();
      return;
    }
    if (button?.parentElement !== header || !form) {
      button?.remove();
      form?.remove();
      button = element("button", "dcw-editor-trigger", "改名");
      button.type = "button";
      button.setAttribute("aria-expanded", "false");
      button.setAttribute("aria-controls", "dcw-friend-form");
      form = element("form", "dcw-friend-form");
      form.id = "dcw-friend-form";
      form.hidden = true;
      const label = element("label", "dcw-friend-label", "本地好友名称");
      const input = element("input", "dcw-friend-input");
      input.type = "text";
      input.maxLength = 40;
      label.append(input);
      const actions = element("div", "dcw-friend-actions");
      const reset = element("button", "dcw-friend-reset", "恢复原名");
      reset.type = "button";
      const cancel = element("button", "dcw-friend-cancel", "取消");
      cancel.type = "button";
      const submit = element("button", "dcw-friend-submit", "保存");
      submit.type = "submit";
      actions.append(reset, cancel, submit);
      form.append(label, actions);
      const close = () => {
        form.hidden = true;
        setAttribute(button, "aria-expanded", "false");
        button.focus();
      };
      const persist = (name) => {
        document.dispatchEvent(new CustomEvent("dcw:save-friend-name", {
          detail: JSON.stringify({ id: form.dataset.dcwFriend, name }),
        }));
        close();
      };
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        if (!form.hidden) {
          close();
          return;
        }
        const name = identity.friendName(form.dataset.dcwFriend);
        input.value = name;
        reset.disabled = !name;
        form.hidden = false;
        setAttribute(button, "aria-expanded", "true");
        input.focus();
      });
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        persist(input.value.trim());
      });
      form.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          close();
        }
      });
      reset.addEventListener("click", () => persist(""));
      cancel.addEventListener("click", close);
      header.append(button);
      root.append(form);
    }
    if (form.dataset.dcwFriend !== id) {
      form.dataset.dcwFriend = id;
      form.hidden = true;
      setAttribute(button, "aria-expanded", "false");
    }
  }

  function renderConversationFilters(root) {
    const native = root.querySelector(".componentsLeftPanelboxList");
    if (!native?.parentElement) return;
    bindSearchLifecycle(root);
    let filters = root.querySelector(".dcw-conversation-filters");
    if (!filters) {
      filters = element("nav", "dcw-conversation-filters");
      filters.setAttribute("aria-label", "会话筛选");
      for (const [mode, title] of conversationModes) {
        const button = element("button", "dcw-filter-button");
        button.type = "button";
        button.dataset.dcwFilter = mode;
        button.append(element("span", "dcw-filter-label", title));
        if (mode === "unread") button.append(element("span", "dcw-filter-count"));
        button.addEventListener("click", () => {
          exitDecoy(root);
          closeSearch(root);
          conversationMode = mode;
          schedule();
        });
        filters.append(button);
      }
    }
    if (filters.parentElement !== native.parentElement) {
      native.before(filters);
    }
    for (const button of filters.querySelectorAll("[data-dcw-filter]")) {
      setAttribute(button, "aria-pressed", String(button.dataset.dcwFilter === conversationMode));
    }
    const unread = identity.conversations("unread");
    const count = unread.reduce((sum, entry) => sum + entry.count, 0);
    const indicator = filters.querySelector(".dcw-filter-count");
    setText(indicator, count ? identity.formatCount(count) : "");
    indicator.hidden = !count;
    if (conversationMode === "all") return;
    let list = native.parentElement.querySelector(".dcw-unread-list");
    if (!list) {
      list = element("div", "dcw-unread-list");
      native.after(list);
    }
    const active = window.conversationStore?.curConversationId;
    const entries = conversationMode === "unread" ? unread : identity.conversations(conversationMode);
    const key = JSON.stringify([conversationMode, active, settings.shortNames, entries.map(({model, name, count}) => [model.id, name, count, model.isMuted])]);
    if (listVersions.get(list) === key) return;
    listVersions.set(list, key);
    const rows = entries.map(({ model, name, count }) => {
      const button = element("button", "dcw-unread-row");
      button.type = "button";
      setAttribute(button, "aria-pressed", String(model.id === active));
      setAttribute(button, "data-dcw-chat-type", model.type === 2 ? "group" : "direct");
      const avatar = element("span", "dcw-name-avatar");
      identity.writeAvatar(avatar, name);
      const description = element("span", "dcw-unread-info");
      const label = element("span", "dcw-unread-title", settings.shortNames ? identity.initials(name) : name);
      label.title = name;
      const meta = element("span", "dcw-unread-meta", model.isMuted ? "已静音" : model.type === 2 ? "群聊" : "单聊");
      description.append(label, meta);
      button.append(avatar, description);
      if (count) button.append(element("span", "dcw-unread-badge", identity.formatCount(count)));
      button.addEventListener("click", () => identity.select(model));
      return button;
    });
    const activeTitle = conversationModes.find(([mode]) => mode === conversationMode)?.[1];
    list.replaceChildren(...(rows.length ? rows : [element("p", "dcw-unread-empty", "暂无" + activeTitle + "会话")]));
  }

  function parseMsgIndex(message) {
    const raw = message?.indexInConversation;
    if (raw == null) return 0n;
    try {
      const s = typeof raw === "bigint" ? raw : BigInt(String(raw));
      return s > 0n ? s : 0n;
    } catch {
      return 0n;
    }
  }

  function renderReadStatus(row, message, convId, maxReadIdx) {
    const previous = row.querySelector(".dcw-read-status");
    const isMine = Boolean(row.querySelector(".messageMessageBoxisFromMe"));
    if (!isMine || row.querySelector(".ContentBottomHasReadwrapper")) {
      previous?.remove();
      return;
    }
    const target = row.querySelector(".MessageBoxContentBottomwrapper")
      ?? row.querySelector(".MessageBoxContentcolumnBox");
    if (!target) {
      previous?.remove();
      return;
    }
    const receipt = message?.__internal_cachedReadReceipt;
    const finished = Array.isArray(receipt?.finishedParticipants) ? receipt.finishedParticipants.length : 0;
    const expected = Array.isArray(receipt?.expectedParticipants) ? receipt.expectedParticipants.length : 0;
    const idx = parseMsgIndex(message);
    let state = "";
    if (finished > 0 || (idx > 0n && maxReadIdx > 0n && idx <= maxReadIdx)) {
      state = "read";
    } else if (expected > 0 || (convId && maxReadIdx > 0n && idx > maxReadIdx)) {
      state = "unread";
    }
    if (!state) {
      previous?.remove();
      return;
    }
    const badge = previous ?? element("span", "dcw-read-status");
    const timeEl = target.querySelector(":scope > .dcw-message-time");
    if (timeEl) {
      if (badge.nextElementSibling !== timeEl) timeEl.before(badge);
    } else if (badge.parentElement !== target) {
      target.append(badge);
    }
    setAttribute(badge, "data-dcw-read", state);
    setText(badge, state === "read" ? "已读" : "未读");
  }

  function renderTime(row, message) {
    const time = message?.createdAt;
    const valid = time instanceof Date && Number.isFinite(time.getTime()) && time.getFullYear() >= 2016;
    const previous = row.querySelector(".dcw-message-time");
    if (!valid) {
      previous?.remove();
      return;
    }
    const target = row.querySelector(".MessageBoxContentBottomwrapper")
      ?? row.querySelector(".MessageBoxContentcolumnBox");
    if (!target) {
      previous?.remove();
      return;
    }
    const stamp = previous ?? element("time", "dcw-message-time");
    if (stamp.parentElement !== target) target.append(stamp);
    setText(stamp, shortTime.format(time));
    setAttribute(stamp, "datetime", time.toISOString());
    setAttribute(stamp, "title", fullTime.format(time));
  }

  function mediaData(message) {
    try {
      return message?.parsedContent ?? {};
    } catch {
      return {};
    }
  }

  function field(value, maxLength = 150) {
    return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
  }

  function photoShare(row, data) {
    const share = row.querySelector(".MessageItemShareAwemecontainer");
    return share && (share.querySelector(".MessageItemShareAwemephotosTag") || data.awemeType === 68) ? share : null;
  }

  function buildDingCard(card, { kind, title, sub, quote, quoteSource, footLeft, actionText }) {
    const key = JSON.stringify([kind, title, sub, quote, quoteSource, footLeft, actionText]);
    if (card.dataset.dcwCardKey === key) return;
    card.dataset.dcwCardKey = key;
    card.replaceChildren();

    const head = element("span", "dcw-dt-card-head");
    const iconBox = element("span", "dcw-dt-card-icon");
    const iconPaths = kind === "comment"
      ? [
          ["path", { d: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" }],
          ["line", { x1: "8", y1: "9", x2: "16", y2: "9" }],
          ["line", { x1: "8", y1: "13", x2: "13", y2: "13" }],
        ]
      : [
          ["path", { d: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" }],
          ["polyline", { points: "14 2 14 8 20 8" }],
          ["polygon", { points: "10 12 15 15 10 18 10 12" }],
        ];
    iconBox.append(createSvg(iconPaths, 18));

    const meta = element("span", "dcw-dt-card-meta");
    meta.append(element("span", "dcw-dt-card-title", title));
    if (sub) meta.append(element("span", "dcw-dt-card-sub", sub));

    const tools = element("span", "dcw-dt-card-tools");
    tools.append(
      createSvg([
        ["path", { d: "M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" }],
        ["path", { d: "M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" }],
      ], 14),
      createSvg([
        ["path", { d: "M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z" }],
      ], 14),
    );
    head.append(iconBox, meta, tools);
    card.append(head);

    if (quote || quoteSource) {
      const quoteBox = element("span", "dcw-dt-card-quote");
      if (quote) quoteBox.append(element("span", "dcw-dt-card-quote-text", quote));
      if (quoteSource) quoteBox.append(element("span", "dcw-dt-card-quote-source", quoteSource));
      card.append(quoteBox);
    }

    const foot = element("span", "dcw-dt-card-foot");
    foot.append(
      element("span", "dcw-dt-card-foot-hint", footLeft),
      element("span", "dcw-dt-card-action", actionText || "查看"),
    );
    card.append(foot);
  }

  function renderVideo(row, data, gallery) {
    const shared = gallery ? null : row.querySelector(".MessageItemShareAwemecontainer, .BulletBulletVideocontainer");
    const privateVideo = shared || gallery ? null : row.querySelector(".MessageBoxContentactiveClickArea video");
    const host = shared ?? privateVideo?.parentElement;
    const old = row.querySelector(".dcw-video-card");
    if (!host) {
      old?.parentElement?.classList.remove("dcw-video-host");
      old?.remove();
      return;
    }
    if (old && old.parentElement !== host) {
      old.parentElement.classList.remove("dcw-video-host");
      old.remove();
    }
    const card = host.querySelector(":scope > .dcw-video-card") ?? element("span", "dcw-video-card dcw-dt-card");
    if (!card.parentElement) host.append(card);
    const originalAuthor = field(identity.readName(shared?.querySelector(".MessageItemShareAwemeauthorName, .BulletBulletVideoauthorName")), 60)
      || field(data.content_name, 60);
    const author = originalAuthor && settings.shortNames ? identity.initials(originalAuthor) : originalAuthor;
    const rawTitle = field(data.content_title, 120) || field(data.aweme_title, 120);
    const title = rawTitle || (shared ? "分享视频资料" : "私信视频文件");
    const sub = author ? (author + (shared ? " · 视频文档" : " · 私信视频")) : (shared ? "视频文档" : "私信视频");
    buildDingCard(card, {
      kind: "video",
      title,
      sub,
      quote: "",
      quoteSource: "",
      footLeft: settings.previewMedia ? "点击预览封面" : "可查看原视频",
      actionText: "查看",
    });
    if (!host.classList.contains("dcw-video-host")) host.classList.add("dcw-video-host");
  }

  function renderCommentShare(row, data) {
    const host = row.querySelector(".MessageItemCommentSharecontainer");
    const old = row.querySelector(".dcw-comment-card");
    if (!host) {
      old?.parentElement?.classList.remove("dcw-comment-host");
      old?.remove();
      return;
    }
    if (old && old.parentElement !== host) {
      old.parentElement.classList.remove("dcw-comment-host");
      old.remove();
    }
    const card = host.querySelector(":scope > .dcw-comment-card") ?? element("span", "dcw-comment-card dcw-dt-card");
    if (!card.parentElement) host.append(card);
    const rawUser = field(data.comment_user_name, 48)
      || field(host.querySelector(".MessageItemCommentSharetitleName")?.textContent, 48)
      || "用户";
    const user = settings.shortNames ? identity.initials(rawUser) : rawUser;
    const commentText = field(data.comment, 180)
      || field(host.querySelector(".MessageItemCommentSharecommentText")?.textContent, 180)
      || "评论内容";
    const awemeTitle = field(data.aweme_title, 90)
      || field(host.querySelector(".MessageItemCommentShareawemeTitle")?.textContent, 90);
    buildDingCard(card, {
      kind: "comment",
      title: "分享 @" + user + " 的评论",
      sub: "来自视频评论",
      quote: commentText,
      quoteSource: awemeTitle ? "来自视频：" + awemeTitle : "",
      footLeft: settings.previewMedia ? "点击预览封面" : "可查看原评论",
      actionText: "查看",
    });
    if (!host.classList.contains("dcw-comment-host")) host.classList.add("dcw-comment-host");
  }

  function renderImages(row, data, gallery) {
    const targets = new Map();
    for (const node of row.querySelectorAll(".MessageItemImageImageBox")) targets.set(node, "[图片]");
    for (const node of row.querySelectorAll(".MessageItemShareAwemerefPreview")) targets.set(node, "[引用预览]");
    if (gallery) {
      const count = data.image_count;
      targets.set(gallery, Number.isSafeInteger(count) && count > 0 ? "[图集] " + count + " 张" : "[图集]");
    }
    for (const previous of row.querySelectorAll(".dcw-image-label")) {
      if (!targets.has(previous.parentElement)) {
        previous.parentElement?.classList.remove("dcw-image-host");
        previous.remove();
      }
    }
    for (const [host, text] of targets) {
      const label = host.querySelector(":scope > .dcw-image-label") ?? element("span", "dcw-image-label");
      if (label.parentElement !== host) host.append(label);
      setText(label, text);
      if (!host.classList.contains("dcw-image-host")) host.classList.add("dcw-image-host");
    }
  }

  function enterDecoy(root, id = DECOY_CHATS[0].id) {
    if (!root || !settings.enabled || !settings.decoyChats) return;
    closeMediaPreview();
    const settingsPanel = root.querySelector(".dcw-settings");
    if (settingsPanel && !settingsPanel.hidden) {
      settingsPanel.hidden = true;
      root.querySelector(".dcw-settings-button")?.setAttribute("aria-expanded", "false");
    }
    const friendForm = root.querySelector(".dcw-friend-form");
    if (friendForm && !friendForm.hidden) {
      friendForm.hidden = true;
      root.querySelector(".dcw-editor-trigger")?.setAttribute("aria-expanded", "false");
    }
    const sendMenu = root.querySelector(".dcw-send-menu");
    if (sendMenu && !sendMenu.hidden) {
      sendMenu.hidden = true;
      root.querySelector(".dcw-send-caret")?.setAttribute("aria-expanded", "false");
    }
    const emojiWrap = document.querySelector(".componentsemojiim-saas-modal .semi-modal-wrap");
    if (emojiWrap) dispatchClick(emojiWrap);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    activeDecoyId = id;
    conversationMode = "all";
    closeSearch(root);
    renderDecoy(root);
    schedule();
  }

  function exitDecoy(root) {
    if (!activeDecoyId) return;
    activeDecoyId = null;
    if (root) renderDecoy(root);
  }

  function buildDecoyStageContent(stage, chat) {
    stage.replaceChildren();
    const header = element("header", "dcw-decoy-header");
    const avatar = element("span", "dcw-decoy-avatar", chat.avatarText);
    avatar.style.background = chat.avatarColor;
    if (chat.shape === "group") avatar.classList.add("dcw-decoy-avatar-sq");
    const titleWrap = element("div", "dcw-decoy-title-wrap");
    titleWrap.append(element("h1", "dcw-decoy-title", chat.title));
    if (chat.tag) titleWrap.append(element("span", "dcw-bot-tag", chat.tag));
    const headActions = element("div", "dcw-decoy-head-actions");
    for (const [label, paths] of [
      ["查找记录", [["circle", { cx: "11", cy: "11", r: "7" }], ["line", { x1: "20", y1: "20", x2: "16.65", y2: "16.65" }]]],
      ["视频会议", [["polygon", { points: "23 7 16 12 23 17 23 7" }], ["rect", { x: "1", y: "5", width: "15", height: "14", rx: "2" }]]],
      ["群成员", [["path", { d: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" }], ["circle", { cx: "9", cy: "7", r: "4" }]]],
      ["更多", [["circle", { cx: "5", cy: "12", r: "1.5" }], ["circle", { cx: "12", cy: "12", r: "1.5" }], ["circle", { cx: "19", cy: "12", r: "1.5" }]]],
    ]) {
      headActions.append(createToolButton(label, paths));
    }
    header.append(avatar, titleWrap, headActions);

    const body = element("div", "dcw-decoy-body");
    body.append(element("p", "dcw-decoy-time-sep", chat.timeDivider));

    if (chat.kind === "doc") {
      const msgRow = element("div", "dcw-decoy-msg");
      const av = element("span", "dcw-decoy-msg-avatar", chat.avatarText);
      av.style.background = chat.avatarColor;
      const col = element("div", "dcw-decoy-msg-col");
      const meta = element("div", "dcw-decoy-msg-meta");
      meta.append(element("span", "", chat.title), element("span", "dcw-bot-tag", chat.tag));
      const card = element("article", "dcw-decoy-doc-card");
      const cardHead = element("div", "dcw-decoy-doc-head");
      const docIcon = element("span", "dcw-decoy-doc-icon");
      docIcon.append(createSvg([["path", { d: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" }], ["polyline", { points: "14 2 14 8 20 8" }]], 16));
      const docTitleWrap = element("div", "dcw-decoy-doc-title-wrap");
      docTitleWrap.append(element("div", "dcw-decoy-doc-name", chat.docTitle), element("div", "dcw-decoy-doc-meta", chat.docMeta));
      cardHead.append(docIcon, docTitleWrap);
      card.append(cardHead);
      for (const [heading, para] of chat.docSections) {
        const sec = element("section", "dcw-decoy-doc-sec");
        sec.append(element("h2", "", heading), element("p", "", para));
        card.append(sec);
      }
      col.append(meta, card);
      msgRow.append(av, col);
      body.append(msgRow);
    } else {
      for (const item of chat.messages) {
        const row = element("div", "dcw-decoy-msg" + (item.me ? " dcw-decoy-msg-me" : ""));
        if (item.me) {
          const bubble = element("div", "dcw-decoy-bubble dcw-decoy-bubble-me", item.text);
          const myAv = element("span", "dcw-decoy-msg-avatar", "我");
          myAv.style.background = "#7B61FF";
          row.append(bubble, myAv);
        } else {
          const av = element("span", "dcw-decoy-msg-avatar", item.avatar);
          av.style.background = item.color;
          const col = element("div", "dcw-decoy-msg-col");
          const meta = element("div", "dcw-decoy-msg-meta");
          meta.append(element("span", "", item.from));
          if (item.tag) meta.append(element("span", "dcw-bot-tag", item.tag));
          const bubble = element("div", "dcw-decoy-bubble", item.text);
          col.append(meta, bubble);
          row.append(av, col);
        }
        body.append(row);
      }
    }

    const composer = element("div", "dcw-decoy-composer");
    const box = element("div", "dcw-decoy-input-card");
    const foot = element("div", "dcw-decoy-input-foot");
    foot.append(element("span", "dcw-decoy-send-btn", "发送(S)"));
    box.append(
      element("div", "dcw-decoy-input-placeholder", "发送给 " + chat.title),
      foot,
    );
    composer.append(box);
    stage.append(header, body, composer);
  }

  function renderDecoy(root) {
    const leftList = root.querySelector(".componentsLeftPanelboxList");
    const rightPanel = root.querySelector(".componentsRightPanelwrapper");
    let decoyList = root.querySelector(".dcw-decoy-list");
    let stage = rightPanel?.querySelector(":scope > .dcw-decoy-stage");

    if (!settings.enabled || !settings.decoyChats) {
      activeDecoyId = null;
      root.removeAttribute("data-dcw-decoy-active");
      decoyList?.remove();
      stage?.remove();
      return;
    }

    if (leftList?.parentElement) {
      if (!decoyList) {
        decoyList = element("div", "dcw-decoy-list");
        decoyList.setAttribute("aria-label", "工作置顶对话");
        for (const chat of DECOY_CHATS) {
          const row = element("button", "dcw-decoy-row");
          row.type = "button";
          row.dataset.dcwDecoyId = chat.id;
          const av = element("span", "dcw-decoy-avatar", chat.avatarText);
          av.style.background = chat.avatarColor;
          if (chat.shape === "group") av.classList.add("dcw-decoy-avatar-sq");
          const info = element("span", "dcw-decoy-row-info");
          const top = element("span", "dcw-decoy-row-top");
          const nameWrap = element("span", "dcw-decoy-row-name-wrap");
          nameWrap.append(element("span", "dcw-decoy-row-name", chat.title));
          if (chat.tag === "机器人") nameWrap.append(element("span", "dcw-bot-tag", chat.tag));
          top.append(nameWrap, element("span", "dcw-decoy-row-time", chat.time));
          info.append(top, element("span", "dcw-decoy-row-preview", chat.preview));
          row.append(av, info);
          row.addEventListener("click", () => enterDecoy(root, chat.id));
          decoyList.append(row);
        }
      }
      if (decoyList.parentElement !== leftList.parentElement || decoyList.nextElementSibling !== leftList) {
        leftList.before(decoyList);
      }
      for (const row of decoyList.querySelectorAll(".dcw-decoy-row")) {
        setAttribute(row, "aria-pressed", String(row.dataset.dcwDecoyId === activeDecoyId));
      }
    }

    if (activeDecoyId && rightPanel) {
      setAttribute(root, "data-dcw-decoy-active", activeDecoyId);
      const chat = DECOY_CHATS.find((c) => c.id === activeDecoyId) ?? DECOY_CHATS[0];
      if (!stage) {
        stage = element("section", "dcw-decoy-stage");
        stage.setAttribute("aria-label", "工作会话");
        rightPanel.append(stage);
      }
      if (stage.dataset.dcwRenderedId !== chat.id) {
        stage.dataset.dcwRenderedId = chat.id;
        buildDecoyStageContent(stage, chat);
      }
    } else {
      root.removeAttribute("data-dcw-decoy-active");
      stage?.remove();
    }
  }

  function scheduleAutoVoiceAsr(root) {
    if (autoAsrBusy || !settings.enabled || !settings.autoVoiceText || activeDecoyId) return;
    if (document.querySelector(".MessageOperatePopWindowwrapper")) return;
    const list = root.querySelector(".messageMessageListlist");
    if (!list) return;
    const listRect = list.getBoundingClientRect();
    let candidate = null;
    for (const row of root.querySelectorAll(rowSelector)) {
      const audioWrap = row.querySelector(".MessageItemAudioaudioBoxWrapper");
      if (!audioWrap || audioWrap.querySelector(".MessageItemAudiovoiceText")) continue;
      const msg = identity.fiberProp(row, "message");
      const key = msg?.serverId || msg?.clientId;
      if (!key || autoAsrAttempted.has(key)) continue;
      const r = audioWrap.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.bottom < listRect.top - 40 || r.top > listRect.bottom + 40) continue;
      candidate = { audioWrap, key };
      break;
    }
    if (!candidate) return;

    autoAsrBusy = true;
    autoAsrAttempted.add(candidate.key);
    root.setAttribute("data-dcw-auto-asr", "");
    const rect = candidate.audioWrap.getBoundingClientRect();
    candidate.audioWrap.dispatchEvent(new MouseEvent("contextmenu", {
      bubbles: true, cancelable: true, clientX: rect.x + 18, clientY: rect.y + 14, button: 2, view: window,
    }));

    let tries = 0;
    const poll = () => {
      tries += 1;
      const items = [...document.querySelectorAll(".MessageOperatePopBodybuttonItem")];
      if (items.length === 0 && tries < 8) {
        window.setTimeout(poll, 60);
        return;
      }
      try {
        const asrBtn = items.find((b) => (b.innerText || "").includes("转文字"));
        if (asrBtn) {
          asrBtn.click();
        } else if (items.length > 0) {
          document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
        }
      } finally {
        window.setTimeout(() => {
          root.removeAttribute("data-dcw-auto-asr");
          autoAsrBusy = false;
          schedule();
        }, 220);
      }
    };
    window.setTimeout(poll, 70);
  }

  function closeMediaPreview() {
    if (mediaPreviewTimer) {
      clearTimeout(mediaPreviewTimer);
      mediaPreviewTimer = 0;
    }
    if (activeMediaPreview) {
      activeMediaPreview.remove();
      activeMediaPreview = null;
    }
  }

  function extractMediaPreview(host, data) {
    const firstUrl = (obj) => {
      if (typeof obj === "string" && obj && !/\.svg(\?|$)/i.test(obj)) return obj;
      if (Array.isArray(obj?.url_list)) {
        const found = obj.url_list.find((u) => typeof u === "string" && u && !/\.svg(\?|$)/i.test(u));
        if (found) return found;
      }
      return "";
    };
    const imgs = [...host.querySelectorAll("img")].filter((img) => {
      const src = img.currentSrc || img.src || "";
      const cls = String(img.className || "");
      return src
        && !src.startsWith("data:image/svg")
        && !/\.svg(\?|$)/i.test(src)
        && !/avatar|icon|tag|badge/i.test(cls);
    });
    imgs.sort((a, b) => ((b.naturalWidth || 0) * (b.naturalHeight || 0)) - ((a.naturalWidth || 0) * (a.naturalHeight || 0)));
    const domImgSrc = imgs[0]?.currentSrc || imgs[0]?.src || "";
    const videoEl = host.querySelector("video");
    const imageSrc = firstUrl(data.cover_url_v2)
      || firstUrl(data.cover_url)
      || firstUrl(data.content_thumb)
      || firstUrl(data.resource_url)
      || domImgSrc
      || videoEl?.poster
      || "";
    const videoSrc = !imageSrc ? (videoEl?.currentSrc || videoEl?.src || "") : "";
    const labelText = host.querySelector(".dcw-dt-card-title")?.textContent?.trim()
      || host.querySelector(".dcw-image-label")?.textContent?.trim()
      || field(data.content_title, 48)
      || field(data.aweme_title, 48)
      || "预览";
    return { imageSrc, videoSrc, labelText };
  }

  function openMediaPreview(root, host) {
    const row = host.closest(rowSelector);
    const message = row ? identity.fiberProp(row, "message") : null;
    const data = mediaData(message);
    const { imageSrc, videoSrc, labelText } = extractMediaPreview(host, data);
    if (!imageSrc && !videoSrc) return false;

    closeMediaPreview();
    const box = element("div", "dcw-media-preview");
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-label", "媒体短暂预览");

    const stage = element("div", "dcw-media-preview-stage");
    if (imageSrc) {
      const img = document.createElement("img");
      img.className = "dcw-media-preview-img";
      img.src = imageSrc;
      img.alt = labelText;
      stage.append(img);
    } else {
      const video = document.createElement("video");
      video.className = "dcw-media-preview-img";
      video.src = videoSrc;
      video.muted = true;
      video.autoplay = true;
      video.playsInline = true;
      stage.append(video);
    }

    const footer = element("div", "dcw-media-preview-footer");
    footer.append(element("span", "dcw-media-preview-caption", labelText), element("span", "dcw-media-preview-timer", "2s"));
    const progress = element("div", "dcw-media-preview-bar");
    const fill = element("div", "dcw-media-preview-bar-fill");
    progress.append(fill);

    box.append(stage, footer, progress);
    box.addEventListener("click", (event) => {
      event.stopPropagation();
      closeMediaPreview();
    });
    root.append(box);
    activeMediaPreview = box;

    const anchor = host.getBoundingClientRect();
    const boxW = 248;
    const boxH = 228;
    const left = Math.max(12, Math.min(anchor.left, window.innerWidth - boxW - 12));
    const top = anchor.top > boxH + 16 ? anchor.top - boxH - 8 : Math.min(anchor.bottom + 8, window.innerHeight - boxH - 12);
    box.style.left = Math.round(left) + "px";
    box.style.top = Math.round(Math.max(52, top)) + "px";

    mediaPreviewTimer = window.setTimeout(closeMediaPreview, mediaPreviewMs);
    return true;
  }

  function closeSticker(host) {
    if (!host) return;
    const state = stickerStates.get(host);
    if (state?.timer) {
      clearTimeout(state.timer);
      state.timer = 0;
    }
    host.removeAttribute("data-dcw-sticker-reveal");
    const label = host.querySelector(".dcw-sticker-label");
    if (label) setAttribute(label, "aria-expanded", "false");
    if (activeSticker === host) activeSticker = null;
  }

  function renderSticker(row, data, message) {
    const host = row.querySelector(".MessageItemEmojiemojiBox");
    const old = row.querySelector(".dcw-sticker-label");
    if (old && old.parentElement !== host) {
      closeSticker(old.parentElement);
      old.remove();
    }
    if (!host) return;
    const key = message?.serverId || message?.clientId || message;
    let state = stickerStates.get(host);
    if (!state || state.key !== key) {
      closeSticker(host);
      state = { key, timer: 0 };
      stickerStates.set(host, state);
    }
    let label = host.querySelector(".dcw-sticker-label");
    if (!label) {
      label = element("button", "dcw-sticker-label");
      label.type = "button";
      label.setAttribute("aria-expanded", "false");
      label.addEventListener("click", (event) => {
        event.stopPropagation();
        if (!settings.enabled || !settings.textStickers || !settings.previewStickers) return;
        if (activeSticker === host) {
          closeSticker(host);
          return;
        }
        closeSticker(activeSticker);
        activeSticker = host;
        host.setAttribute("data-dcw-sticker-reveal", "");
        setAttribute(label, "aria-expanded", "true");
        const current = stickerStates.get(host);
        current.timer = setTimeout(() => closeSticker(host), stickerPreviewMs);
      });
      host.append(label);
    }
    label.disabled = !settings.previewStickers;
    const name = field(data.display_name, 48);
    setText(label, name ? "[表情包] " + name : "[表情包]");
  }

  function editorHasContent(root) {
    const editor = root.querySelector(".messageEditorinputArea");
    if (!editor) return false;
    const raw = (editor.textContent || "").replace(/[\u200B-\u200D\uFEFF\s]/g, "");
    return raw.length > 0;
  }

  function syncComposerSendState(root) {
    const split = root.querySelector(".dcw-send-split");
    if (!split) return;
    const canSend = editorHasContent(root);
    setAttribute(split, "data-dcw-can-send", String(canSend));
    const mainBtn = split.querySelector(".dcw-send-main");
    if (mainBtn) mainBtn.disabled = !canSend;
  }

  function dispatchClick(node) {
    if (!node) return false;
    node.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window }));
    return true;
  }

  function triggerNativeUpload(root) {
    const trigger = root.querySelector(".MsgInputFileUploadim-saas-fileUploader .semi-upload-add")
      ?? root.querySelector(".MsgInputFileUploadim-saas-fileUploader input.semi-upload-hidden-input");
    if (typeof trigger?.click === "function") {
      trigger.click();
    } else {
      dispatchClick(trigger);
    }
  }

  function triggerNativeEmoji(root, anchorBtn) {
    const existingModal = document.querySelector(".componentsemojiim-saas-modal");
    if (existingModal) {
      const wrap = existingModal.querySelector(".semi-modal-wrap, .semi-modal-mask");
      if (wrap) {
        dispatchClick(wrap);
        return;
      }
    }
    const icon = root.querySelector(".messageMsgInputiconAction");
    if (!icon) return;
    if (anchorBtn) {
      const rect = anchorBtn.getBoundingClientRect();
      const left = Math.max(12, Math.min(rect.left - 8, window.innerWidth - 380));
      const bottom = Math.max(64, window.innerHeight - rect.top + 10);
      root.style.setProperty("--dcw-emoji-left", Math.round(left) + "px");
      root.style.setProperty("--dcw-emoji-bottom", Math.round(bottom) + "px");
    }
    dispatchClick(icon);
  }

  function triggerNativeSend(root) {
    if (!editorHasContent(root)) return;
    const btn = root.querySelector(".messageMsgInputpublishBtn, .messageMsgInputpublishRedBtn");
    if (btn) {
      dispatchClick(btn);
      window.setTimeout(() => syncComposerSendState(root), 60);
      return;
    }
    const editor = root.querySelector(".messageEditorinputArea");
    if (editor) {
      editor.focus();
      editor.dispatchEvent(new KeyboardEvent("keydown", {
        key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true,
      }));
      window.setTimeout(() => syncComposerSendState(root), 60);
    }
  }

  function insertEditorText(root, text) {
    const editor = root.querySelector(".messageEditorinputArea");
    if (!editor) return;
    editor.focus();
    try {
      document.execCommand("insertText", false, text);
    } catch {
      editor.dispatchEvent(new InputEvent("beforeinput", { inputType: "insertText", data: text, bubbles: true, cancelable: true }));
    }
    syncComposerSendState(root);
    window.setTimeout(() => syncComposerSendState(root), 40);
  }

  function setSendMode(root, mode) {
    sendMode = mode === "ctrl_enter" ? "ctrl_enter" : "enter";
    try {
      localStorage.setItem("dcw_send_mode", sendMode);
    } catch {}
    const menu = root.querySelector(".dcw-send-menu");
    if (menu) {
      for (const opt of menu.querySelectorAll("[data-dcw-send-mode]")) {
        setAttribute(opt, "aria-checked", String(opt.dataset.dcwSendMode === sendMode));
      }
      menu.hidden = true;
    }
    const caret = root.querySelector(".dcw-send-caret");
    if (caret) {
      caret.setAttribute("aria-expanded", "false");
      caret.title = sendMode === "ctrl_enter"
        ? "当前：Ctrl+Enter 发送 / Enter 换行"
        : "当前：Enter 发送 / Shift+Enter 换行";
    }
  }

  function createChipButton(label, paths, title, onClick) {
    const btn = element("button", "dcw-chip-btn");
    btn.type = "button";
    btn.title = title || label;
    btn.append(createSvg(paths, 14), element("span", "", label));
    if (onClick) btn.addEventListener("click", onClick);
    return btn;
  }

  function createToolButton(label, paths, opts = {}) {
    const btn = element("button", "dcw-tool-btn" + (opts.className ? " " + opts.className : ""));
    btn.type = "button";
    btn.title = opts.title || label;
    btn.setAttribute("aria-label", label);
    btn.append(createSvg(paths, 17));
    if (opts.caret) {
      btn.append(createSvg([["polyline", { points: "6 9 12 15 18 9" }]], 11));
    }
    if (opts.onClick) btn.addEventListener("click", opts.onClick);
    return btn;
  }

  function renderComposerChrome(root) {
    const area = root.querySelector(".componentsRightPanelinputArea");
    const container = area?.querySelector(".messageMsgInputcontainer");
    const inputColumn = container?.querySelector(".messageMsgInputinputColumn");
    if (!area || !container || !inputColumn) return;

    const editor = container.querySelector(".messageEditorinputArea");
    if (editor) {
      if (editor.getAttribute("data-placeholder") === "发送消息") {
        editor.setAttribute("data-placeholder", "请输入消息");
      }
      if (!editor.dataset.dcwComposerBound) {
        editor.dataset.dcwComposerBound = "1";
        const onEdit = () => syncComposerSendState(root);
        editor.addEventListener("input", onEdit);
        editor.addEventListener("keyup", onEdit);
        editor.addEventListener("paste", () => window.setTimeout(onEdit, 30));
        editor.addEventListener("keydown", (event) => {
          if (event.isComposing || event.key !== "Enter") return;
          if (sendMode === "ctrl_enter") {
            if (event.ctrlKey || event.metaKey) {
              event.preventDefault();
              event.stopImmediatePropagation();
              triggerNativeSend(root);
            } else if (!event.shiftKey && !event.altKey) {
              event.preventDefault();
              event.stopImmediatePropagation();
              editor.dispatchEvent(new KeyboardEvent("keydown", {
                key: "Enter", code: "Enter", keyCode: 13, which: 13, shiftKey: true, bubbles: true, cancelable: true,
              }));
            }
          } else if (event.ctrlKey || event.metaKey) {
            event.preventDefault();
            event.stopImmediatePropagation();
            triggerNativeSend(root);
          }
        }, true);
      }
    }

    let chips = area.querySelector(":scope > .dcw-composer-chips");
    if (!chips) {
      chips = element("div", "dcw-composer-chips");
      chips.append(
        createChipButton("群直播", [
          ["circle", { cx: "12", cy: "12", r: "2.5" }],
          ["path", { d: "M16.24 7.76a6 6 0 0 1 0 8.49" }],
          ["path", { d: "M7.76 16.24a6 6 0 0 1 0-8.49" }],
          ["path", { d: "M19.07 4.93a10 10 0 0 1 0 14.14" }],
          ["path", { d: "M4.93 19.07a10 10 0 0 1 0-14.14" }],
        ], "群直播"),
        createChipButton("水印拍照", [
          ["path", { d: "M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" }],
          ["circle", { cx: "12", cy: "13", r: "4" }],
        ], "发送图片 / 水印拍照", () => triggerNativeUpload(root)),
        createChipButton("钉住消息", [
          ["path", { d: "M12 17v5" }],
          ["path", { d: "M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16h14v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" }],
        ], "钉住消息"),
        createToolButton("更多快捷入口", [
          ["line", { x1: "4", y1: "7", x2: "20", y2: "7" }],
          ["line", { x1: "4", y1: "12", x2: "20", y2: "12" }],
          ["line", { x1: "4", y1: "17", x2: "14", y2: "17" }],
        ], { className: "dcw-chip-more", title: "快捷栏选项" }),
      );
      container.before(chips);
    }

    let toolbar = container.querySelector(":scope > .dcw-composer-toolbar");
    if (!toolbar) {
      toolbar = element("div", "dcw-composer-toolbar");
      const left = element("div", "dcw-composer-left");
      const emojiBtn = createToolButton("表情", [
        ["circle", { cx: "12", cy: "12", r: "9" }],
        ["path", { d: "M8.5 14.5s1.3 1.8 3.5 1.8 3.5-1.8 3.5-1.8" }],
        ["line", { x1: "9", y1: "10", x2: "9.01", y2: "10" }],
        ["line", { x1: "15", y1: "10", x2: "15.01", y2: "10" }],
      ], { title: "表情", onClick: () => triggerNativeEmoji(root, emojiBtn) });
      left.append(
        emojiBtn,
        createToolButton("点赞", [
          ["path", { d: "M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3z" }],
          ["path", { d: "M7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3" }],
        ], { title: "插入点赞表情 [赞]", onClick: () => insertEditorText(root, "[赞]") }),
        createToolButton("提及成员", [
          ["circle", { cx: "12", cy: "12", r: "4" }],
          ["path", { d: "M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-3.92 7.94" }],
        ], { title: "@ 提及成员", onClick: () => insertEditorText(root, "@") }),
        createToolButton("文本格式", [
          ["path", { d: "M4 18L9.5 6L15 18" }],
          ["line", { x1: "6" , y1: "14", x2: "13", y2: "14" }],
          ["path", { d: "M17 12.5c.8-.6 2.5-.6 3 .5v5" }],
          ["circle", { cx: "18.5", cy: "16", r: "1.5" }],
        ], { title: "富文本格式（待接入）" }),
        createToolButton("截图", [
          ["circle", { cx: "6", cy: "6", r: "2.5" }],
          ["circle", { cx: "6", cy: "18", r: "2.5" }],
          ["line", { x1: "20", y1: "4", x2: "8.12", y2: "15.88" }],
          ["line", { x1: "14.47", y1: "14.48", x2: "20", y2: "20" }],
          ["line", { x1: "8.12", y1: "8.12", x2: "12", y2: "12" }],
        ], { className: "dcw-tool-has-caret", caret: true, title: "截图（待接入）" }),
        createToolButton("发送文件", [
          ["path", { d: "M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" }],
        ], { title: "发送文件", onClick: () => triggerNativeUpload(root) }),
        createToolButton("更多", [
          ["circle", { cx: "12", cy: "12", r: "9" }],
          ["line", { x1: "12", y1: "8", x2: "12", y2: "16" }],
          ["line", { x1: "8", y1: "12", x2: "16", y2: "12" }],
        ], { title: "更多功能（待接入）" }),
      );

      const right = element("div", "dcw-composer-right");
      const expandBtn = createToolButton("展开输入框", [
        ["polyline", { points: "15 3 21 3 21 9" }],
        ["polyline", { points: "9 21 3 21 3 15" }],
        ["line", { x1: "21", y1: "3", x2: "14", y2: "10" }],
        ["line", { x1: "3", y1: "21", x2: "10", y2: "14" }],
      ], {
        title: "展开 / 收起输入区",
        onClick: () => {
          area.toggleAttribute("data-dcw-composer-expanded");
          expandBtn.setAttribute("aria-pressed", String(area.hasAttribute("data-dcw-composer-expanded")));
        },
      });
      right.append(
        createToolButton("发送图片", [
          ["rect", { x: "3", y: "3", width: "18", height: "18", rx: "2" }],
          ["circle", { cx: "8.5", cy: "8.5", r: "1.5" }],
          ["polyline", { points: "21 15 16 10 5 21" }],
        ], { title: "发送图片", onClick: () => triggerNativeUpload(root) }),
        createToolButton("语音消息", [
          ["path", { d: "M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" }],
          ["path", { d: "M19 10v2a7 7 0 0 1-14 0v-2" }],
          ["line", { x1: "12", y1: "19", x2: "12", y2: "23" }],
          ["line", { x1: "8", y1: "23", x2: "16", y2: "23" }],
        ], { title: "语音输入（待接入）" }),
        expandBtn,
      );

      const sendWrap = element("div", "dcw-send-wrap");
      const sendSplit = element("div", "dcw-send-split");
      sendSplit.setAttribute("data-dcw-can-send", "false");
      const sendMain = element("button", "dcw-send-main", "发送(S)");
      sendMain.type = "button";
      sendMain.disabled = true;
      sendMain.addEventListener("click", () => triggerNativeSend(root));
      const sendCaret = element("button", "dcw-send-caret");
      sendCaret.type = "button";
      sendCaret.setAttribute("aria-haspopup", "menu");
      sendCaret.setAttribute("aria-expanded", "false");
      sendCaret.setAttribute("aria-label", "发送快捷键设置");
      sendCaret.title = sendMode === "ctrl_enter"
        ? "当前：Ctrl+Enter 发送 / Enter 换行"
        : "当前：Enter 发送 / Shift+Enter 换行";
      sendCaret.append(createSvg([["polyline", { points: "6 9 12 15 18 9" }]], 12));

      const sendMenu = element("div", "dcw-send-menu");
      sendMenu.setAttribute("role", "menu");
      sendMenu.hidden = true;
      for (const [mode, label] of [["enter", "按 Enter 键发送消息"], ["ctrl_enter", "按 Ctrl + Enter 键发送消息"]]) {
        const item = element("button", "dcw-send-menu-item");
        item.type = "button";
        item.setAttribute("role", "menuitemradio");
        item.dataset.dcwSendMode = mode;
        item.setAttribute("aria-checked", String(mode === sendMode));
        item.append(element("span", "dcw-send-check", "✓"), element("span", "", label));
        item.addEventListener("click", (event) => {
          event.stopPropagation();
          setSendMode(root, mode);
        });
        sendMenu.append(item);
      }
      sendCaret.addEventListener("click", (event) => {
        event.stopPropagation();
        const show = sendMenu.hidden;
        sendMenu.hidden = !show;
        sendCaret.setAttribute("aria-expanded", String(show));
      });
      if (!root.dataset.dcwSendMenuDismiss) {
        root.dataset.dcwSendMenuDismiss = "1";
        document.addEventListener("mousedown", (event) => {
          const menu = root.querySelector(".dcw-send-menu");
          if (menu && !menu.hidden && !event.target?.closest?.(".dcw-send-wrap")) {
            menu.hidden = true;
            root.querySelector(".dcw-send-caret")?.setAttribute("aria-expanded", "false");
          }
        }, true);
      }

      sendSplit.append(sendMain, element("span", "dcw-send-divider"), sendCaret);
      sendWrap.append(sendSplit, sendMenu);
      right.append(sendWrap);

      toolbar.append(left, right);
      inputColumn.after(toolbar);
    }
    syncComposerSendState(root);
    window.setTimeout(() => syncComposerSendState(root), 40);
  }

  function render() {
    const root = document.querySelector(rootSelector);
    if (!root) return;
    root.toggleAttribute("data-dcw-active", settings.enabled);
    root.toggleAttribute("data-dcw-video", settings.enabled && settings.videoCards);
    root.toggleAttribute("data-dcw-stickers", settings.enabled && settings.textStickers);
    root.toggleAttribute("data-dcw-images", settings.enabled && settings.imageTexts);
    root.toggleAttribute("data-dcw-filtered", settings.enabled && conversationMode !== "all");
    if (activeSticker && (!activeSticker.isConnected || !settings.enabled || !settings.textStickers || !settings.previewStickers)) {
      closeSticker(activeSticker);
    }
    if (activeMediaPreview && (!activeMediaPreview.isConnected || !settings.enabled || !settings.previewMedia)) {
      closeMediaPreview();
    }
    if (!settings.enabled) {
      document.dispatchEvent(new Event("dcw:ready"));
      return;
    }
    const bar = root.querySelector(":scope > .dcw-topbar") ?? createToolbar(root);
    for (const input of bar.querySelectorAll("[data-dcw-option]")) {
      input.checked = settings[input.dataset.dcwOption];
      input.disabled = (input.dataset.dcwOption === "previewStickers" && !settings.textStickers)
        || (input.dataset.dcwOption === "previewMedia" && !settings.videoCards && !settings.imageTexts);
    }
    identity.refresh(root, settings.shortNames);
    renderFriendEditor(root);
    renderConversationFilters(root);
    renderDecoy(root);
    renderComposerChrome(root);
    const convId = window.conversationStore?.curConversationId || "";
    const rows = [...root.querySelectorAll(rowSelector)];
    let maxReadIdx = convId ? (maxReadIndexByConv.get(convId) ?? 0n) : 0n;
    const rowMessages = rows.map((row) => {
      const message = identity.fiberProp(row, "message");
      if (convId && row.querySelector(".messageMessageBoxisFromMe")) {
        const receipt = message?.__internal_cachedReadReceipt;
        const finished = Array.isArray(receipt?.finishedParticipants) ? receipt.finishedParticipants.length : 0;
        if (finished > 0 || row.querySelector(".ContentBottomHasReadwrapper")) {
          const idx = parseMsgIndex(message);
          if (idx > maxReadIdx) maxReadIdx = idx;
        }
      }
      return [row, message];
    });
    if (convId && maxReadIdx > 0n) maxReadIndexByConv.set(convId, maxReadIdx);

    for (const [row, message] of rowMessages) {
      identity.renderPersonRow(row, message, settings.shortNames);
      renderTime(row, message);
      renderReadStatus(row, message, convId, maxReadIdx);
      const data = mediaData(message);
      const gallery = photoShare(row, data);
      if (settings.videoCards) renderVideo(row, data, gallery);
      renderCommentShare(row, data);
      if (settings.imageTexts) renderImages(row, data, gallery);
      if (settings.textStickers) renderSticker(row, data, message);
    }
    scheduleAutoVoiceAsr(root);
    document.dispatchEvent(new Event("dcw:ready"));
  }

  function schedule() {
    if (pendingFrame) return;
    pendingFrame = requestAnimationFrame(() => {
      pendingFrame = 0;
      render();
    });
  }

  document.addEventListener("dcw:preferences", ({ detail }) => {
    if (typeof detail !== "string" || detail.length > 320) return;
    let prefs;
    try {
      prefs = JSON.parse(detail);
    } catch {
      return;
    }
    for (const name of Object.keys(settings)) {
      if (typeof prefs?.[name] === "boolean") settings[name] = prefs[name];
    }
    schedule();
  });
  document.addEventListener("dcw:friend-names", ({ detail }) => {
    if (typeof detail !== "string") return;
    try {
      const names = JSON.parse(detail);
      if (!Array.isArray(names)) return;
      identity.setFriendNames(names.filter((entry) => Array.isArray(entry) && typeof entry[0] === "string"
        && typeof entry[1] === "string" && entry[1].length <= 40));
    } catch {
      return;
    }
    schedule();
  });
  document.addEventListener("click", (event) => {
    if (!settings.enabled) return;
    const root = document.querySelector(rootSelector);
    if (!root) return;
    if (activeDecoyId && event.target?.closest?.(".conversationConversationItemwrapper, .dcw-unread-row")) {
      exitDecoy(root);
      return;
    }
    if (!settings.previewMedia) return;
    const host = event.target?.closest?.(".dcw-video-host, .dcw-image-host, .dcw-comment-host");
    if (!host || !root.contains(host)) return;
    if (openMediaPreview(root, host)) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
    }
  }, true);
  document.addEventListener("keydown", (event) => {
    if (!settings.enabled) return;
    const root = document.querySelector(rootSelector);
    if (event.key === "Escape") {
      if (settings.decoyChats && root) {
        event.preventDefault();
        event.stopPropagation();
        enterDecoy(root, DECOY_CHATS[0].id);
        return;
      }
      if (activeMediaPreview) {
        closeMediaPreview();
        return;
      }
    }
    if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === "f") {
      if (!root) return;
      event.preventDefault();
      exitDecoy(root);
      openSearch(root);
    }
  }, true);
  document.addEventListener("scroll", schedule, { capture: true, passive: true });
  new MutationObserver(schedule).observe(document.documentElement, {
    childList: true, subtree: true, attributes: true, attributeFilter: ["data-index", "class"],
  });
  window.setInterval(() => {
    if (settings.enabled && !document.hidden) schedule();
  }, 2000);
  document.dispatchEvent(new Event("dcw:read-preferences"));
})();
