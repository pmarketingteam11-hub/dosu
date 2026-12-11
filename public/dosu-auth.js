(function () {
  var root = document.createElement("section");
  root.className = "dosu-auth";
  root.setAttribute("aria-label", "로그인");
  var state = { phase: "loading", user: null, error: "", busy: false };

  function field(label, type, name, autocomplete, maxLength) {
    var wrap = document.createElement("label");
    wrap.textContent = label;
    var input = document.createElement("input");
    input.type = type;
    input.name = name;
    input.autocomplete = autocomplete;
    input.maxLength = maxLength;
    input.required = type !== "text";
    wrap.appendChild(input);
    return { wrap: wrap, input: input };
  }

  function render() {
    root.replaceChildren();
    var kicker = document.createElement("p");
    kicker.className = "kicker";
    kicker.textContent = "ACCOUNT";
    root.appendChild(kicker);
    if (state.phase === "loading") {
      var wait = document.createElement("p");
      wait.className = "hint";
      wait.textContent = "계정 확인 중";
      root.appendChild(wait);
      return;
    }
    if (state.user) {
      var who = document.createElement("p");
      who.className = "who";
      who.textContent = state.user.name + " 님";
      var hint = document.createElement("p");
      hint.className = "hint";
      hint.textContent = "저장되는 룩은 이 계정의 것만 남습니다.";
      if (state.user.isAdmin) {
        hint.textContent += " 이 계정은 분기 투표를 관리합니다.";
      }
      var out = document.createElement("button");
      out.type = "button";
      out.className = "btn ghost";
      out.textContent = "로그아웃";
      out.disabled = state.busy;
      out.addEventListener("click", logout);
      root.append(who, hint, out);
      return;
    }
    var form = document.createElement("form");
    var email = field("이메일", "email", "email", "username", 200);
    var password = field("비밀번호", "password", "password", "current-password", 72);
    var name = field("이름", "text", "name", "nickname", 40);
    name.input.required = false;
    name.input.placeholder = "가입할 때";
    var row = document.createElement("div");
    row.className = "row";
    var login = document.createElement("button");
    login.type = "submit";
    login.className = "btn";
    login.textContent = "로그인";
    var join = document.createElement("button");
    join.type = "button";
    join.className = "btn ghost";
    join.textContent = "가입";
    login.disabled = state.busy;
    join.disabled = state.busy;
    row.append(login, join);
    var note = document.createElement("p");
    note.className = "hint";
    note.textContent = "공개 사이트입니다. 로그인한 사람의 룩만 저장됩니다.";
    form.append(email.wrap, password.wrap, name.wrap, row, note);
    if (state.error) {
      var err = document.createElement("p");
      err.className = "form-error";
      err.setAttribute("role", "alert");
      err.textContent = state.error;
      form.appendChild(err);
    }
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      send("/api/auth/login", {
        email: email.input.value,
        password: password.input.value,
      });
    });
    join.addEventListener("click", function () {
      send("/api/auth/register", {
        email: email.input.value,
        password: password.input.value,
        name: name.input.value,
      });
    });
    root.appendChild(form);
  }

  function send(url, body) {
    state.busy = true;
    state.error = "";
    render();
    fetch(url, {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    })
      .then(function (response) {
        return response.json().then(function (data) {
          return { ok: response.ok, data: data };
        });
      })
      .then(function (result) {
        if (!result.ok || !result.data.ok) {
          state.busy = false;
          state.error = (result.data && result.data.error) || "로그인하지 못했습니다.";
          render();
          return;
        }
        window.location.reload();
      })
      .catch(function () {
        state.busy = false;
        state.error = "서버에 닿지 못했습니다.";
        render();
      });
  }

  function logout() {
    state.busy = true;
    render();
    fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" }).finally(function () {
      window.location.reload();
    });
  }

  function ensure() {
    var slot = document.getElementById("dosu-auth-slot");
    if (!slot) return;
    if (root.parentElement !== slot) slot.appendChild(root);
  }

  function start() {
    var mount = document.getElementById("root");
    if (!mount) return;
    new MutationObserver(ensure).observe(mount, { childList: true, subtree: true });
    ensure();
    render();
    fetch("/api/auth/me", { credentials: "same-origin" })
      .then(function (response) {
        return response.json();
      })
      .then(function (data) {
        state.phase = "ready";
        state.user = data && data.signedIn ? data.user : null;
        render();
        ensure();
      })
      .catch(function () {
        state.phase = "ready";
        state.error = "계정을 확인하지 못했습니다.";
        render();
      });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
