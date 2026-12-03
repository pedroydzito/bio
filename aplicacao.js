(function () {
  var ENDPOINT = "https://sqwcsncrlzznxwksrche.supabase.co/rest/v1/aplicacoes_identidade";
  var ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNxd2NzbmNybHp6bnh3a3NyY2hlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTExNjI3MzEsImV4cCI6MjEwNjczODczMX0.WTdO308gbwEYOVhLdMQX7UtmnUwT6Jwf3NRdm8l6UjM";

  var form = document.getElementById("form");
  var button = document.getElementById("enviar");
  var aviso = document.getElementById("aviso");
  var status = document.getElementById("status");
  var fluxo = document.getElementById("fluxo");
  var sucesso = document.getElementById("sucesso");
  var sending = false;

  var blocoIg = document.getElementById("bloco-ig");
  var blocoWa = document.getElementById("bloco-wa");
  var blocoOutro = document.getElementById("bloco-outro");

  function checked(name) {
    var el = form.querySelector('input[name="' + name + '"]:checked');
    return el ? el.value : "";
  }

  function syncContato() {
    var modo = checked("contato_preferido");
    var ig = modo === "Instagram" || modo === "Os dois";
    var wa = modo === "WhatsApp" || modo === "Os dois";
    blocoIg.hidden = !ig;
    blocoWa.hidden = !wa;
  }

  function syncChegou() {
    blocoOutro.hidden = checked("chegou") !== "Outro";
  }

  form.addEventListener("change", function (event) {
    if (event.target.name === "contato_preferido") syncContato();
    if (event.target.name === "chegou") syncChegou();
  });

  function clearErrors() {
    var errors = form.querySelectorAll(".field-error");
    for (var i = 0; i < errors.length; i++) errors[i].remove();
    var invalid = form.querySelectorAll("[aria-invalid]");
    for (var j = 0; j < invalid.length; j++) invalid[j].removeAttribute("aria-invalid");
  }

  function showFieldError(anchorId, message) {
    var anchor = document.getElementById(anchorId);
    var note = document.createElement("p");
    note.className = "field-error";
    note.textContent = message;
    if (!anchor) {
      form.appendChild(note);
      return form;
    }
    if (anchor.matches("input, textarea")) anchor.setAttribute("aria-invalid", "true");
    var check = anchor.closest(".check");
    if (check) {
      check.insertAdjacentElement("afterend", note);
      return check;
    }
    var host = anchor.closest(".field") || anchor.parentElement || form;
    host.appendChild(note);
    return host;
  }

  function isSemInstagram(value) {
    var s = value.trim().toLowerCase();
    return (
      s === "ainda não tem" ||
      s === "ainda nao tem" ||
      s === "não tem" ||
      s === "nao tem" ||
      s === "sem instagram"
    );
  }

  function handleFrom(raw) {
    var v = raw.trim();
    v = v.replace(/^https?:\/\/(www\.)?instagram\.com\//i, "");
    v = v.split(/[/?#]/)[0];
    v = v.replace(/^@+/, "");
    return v;
  }

  function validHandle(raw) {
    var handle = handleFrom(raw);
    if (!/^[A-Za-z0-9._]{1,30}$/.test(handle)) return null;
    return "@" + handle;
  }

  function phoneValue(raw) {
    var t = raw.trim();
    var digits = t.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 15) return null;
    if (t.length <= 40) return t;
    return digits.length <= 40 ? digits : null;
  }

  function clipOrNull(value, max) {
    var v = (value || "").trim();
    if (!v || v.length > max) return null;
    return v;
  }

  function tracking() {
    var q = new URLSearchParams(window.location.search);
    var utm = function (key) {
      return clipOrNull(q.get(key), 200);
    };
    var content = utm("utm_content");
    if (!content) {
      var parts = [];
      var keys = ["fbclid", "ad_id", "adset_id"];
      for (var i = 0; i < keys.length; i++) {
        var bit = (q.get(keys[i]) || "").trim();
        if (bit) parts.push(keys[i] + "=" + bit);
      }
      var joined = parts.join("&");
      if (joined && joined.length <= 200) content = joined;
    }
    return {
      utm_source: utm("utm_source"),
      utm_medium: utm("utm_medium"),
      utm_campaign: utm("utm_campaign"),
      utm_content: content
    };
  }

  function collect() {
    var errors = [];
    var nome = document.getElementById("nome").value.trim();
    var negocio = document.getElementById("negocio").value.trim();
    var vende = document.getElementById("vende").value.trim();
    var igMarcaRaw = document.getElementById("ig_marca").value.trim();
    var site = document.getElementById("site").value.trim();
    var momento = checked("momento");
    var porque = document.getElementById("porque").value.trim();
    var prazo = checked("prazo");
    var pacote = checked("pacote_interesse");
    var pagamento = checked("pagamento_preferido");
    var contato = checked("contato_preferido");
    var chegou = checked("chegou");
    var outro = document.getElementById("chegou_outro").value.trim();
    var cidade = document.getElementById("cidade").value.trim();
    var mais = document.getElementById("mais").value.trim();
    var ciente = document.getElementById("ciente").checked;
    var querIg = contato === "Instagram" || contato === "Os dois";
    var querWa = contato === "WhatsApp" || contato === "Os dois";

    if (nome.length < 2 || nome.length > 120) {
      errors.push(["nome", "Me diz como tu quer ser chamado."]);
    }
    if (negocio.length < 2 || negocio.length > 200) {
      errors.push(["negocio", "Qual é o nome da marca?"]);
    }
    if (vende.length < 3 || vende.length > 700) {
      errors.push(["vende", "Conta o que tu faz, ou o que a marca vende."]);
    }

    var igMarca = "";
    if (!igMarcaRaw) {
      errors.push(["ig_marca", "Me passa o @ da marca, ou escreve que ainda não tem."]);
    } else if (isSemInstagram(igMarcaRaw)) {
      igMarca = "ainda não tem";
    } else {
      igMarca = validHandle(igMarcaRaw);
      if (!igMarca) errors.push(["ig_marca", "Escreve só o @, ou diz que ainda não tem."]);
    }

    if (site.length > 200 || /\s/.test(site)) {
      errors.push(["site", "Confere o site. Sem espaço, e pode deixar em branco."]);
    }

    if (!momento) errors.push(["field-momento", "Escolhe o estágio da marca."]);
    if (porque.length < 3 || porque.length > 500) {
      errors.push(["porque", "Me conta por que agora."]);
    }
    if (!prazo) errors.push(["field-prazo", "Escolhe o prazo que tu tem em mente."]);
    if (!pacote) errors.push(["field-pacote", "Escolhe o pacote, ou marca que ainda não sabe."]);
    if (!pagamento) errors.push(["field-pagamento", "Escolhe a forma de pagamento."]);
    if (!contato) errors.push(["field-contato", "Escolhe por onde eu te chamo."]);

    var instagram = null;
    if (querIg) {
      instagram = validHandle(document.getElementById("ig_contato").value);
      if (!instagram) errors.push(["ig_contato", "Me passa teu @."]);
    }

    var whatsapp = null;
    if (querWa) {
      whatsapp = phoneValue(document.getElementById("whatsapp").value);
      if (!whatsapp) errors.push(["whatsapp", "Me passa teu WhatsApp com DDD."]);
    }

    if (!chegou) errors.push(["field-chegou", "Me diz como tu chegou aqui."]);
    if (chegou === "Outro" && (outro.length < 2 || outro.length > 80)) {
      errors.push(["chegou_outro", "Conta por onde tu chegou."]);
    }
    if (cidade.length < 2 || cidade.length > 80) {
      errors.push(["cidade", "Me diz a cidade e o estado."]);
    }
    if (mais.length > 400) {
      errors.push(["mais", "Encurta um pouco esse último texto."]);
    }
    if (!ciente) {
      errors.push(["ciente", "Marca que tu está ciente dos valores pra eu receber a aplicação."]);
    }

    if (errors.length) return { errors: errors };

    var chegouTexto = chegou === "Outro" ? "Outro: " + outro : chegou;
    var linhas = [
      vende,
      "",
      "Por que agora: " + porque,
      "Cidade: " + cidade,
      "Chegou por: " + chegouTexto
    ];
    if (mais) linhas.push("Mais: " + mais);
    var oQueVende = linhas.join("\n");
    if (oQueVende.length > 2000) {
      return { errors: [["vende", "Encurta um pouco as respostas pra eu conseguir receber."]] };
    }

    var presencaPartes = [];
    if (igMarca) presencaPartes.push(igMarca);
    if (site) presencaPartes.push(site);
    var presenca = presencaPartes.join("\n");
    if (presenca.length > 300) {
      return { errors: [["site", "Site e Instagram juntos passaram do limite. Encurta o site."]] };
    }

    var utm = tracking();
    var ua = (navigator.userAgent || "").slice(0, 500);
    var payload = {
      nome: nome,
      negocio: negocio,
      o_que_vende: oQueVende,
      site_ou_instagram_do_negocio: presenca,
      momento: momento,
      prazo: prazo,
      pacote_interesse: pacote,
      pagamento_preferido: pagamento,
      contato_preferido: contato,
      ciente_valores: true
    };
    if (whatsapp) payload.whatsapp = whatsapp;
    if (instagram) payload.instagram = instagram;
    if (ua) payload.user_agent = ua;
    if (utm.utm_source) payload.utm_source = utm.utm_source;
    if (utm.utm_medium) payload.utm_medium = utm.utm_medium;
    if (utm.utm_campaign) payload.utm_campaign = utm.utm_campaign;
    if (utm.utm_content) payload.utm_content = utm.utm_content;

    return { payload: payload };
  }

  function showFail(offline) {
    aviso.hidden = false;
    aviso.textContent = offline
      ? "Sem conexão agora. Quando a internet voltar, tenta de novo."
      : "Não consegui enviar agora. Dá uma olhada na conexão e tenta de novo.";
    status.textContent = aviso.textContent;
  }

  function showSuccess() {
    fluxo.hidden = true;
    sucesso.hidden = false;
    var titulo = document.getElementById("sucesso-titulo");
    if (titulo) titulo.focus();
    window.scrollTo(0, 0);
  }

  syncContato();
  syncChegou();

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (sending) return;
    syncContato();
    syncChegou();
    clearErrors();
    aviso.hidden = true;

    var result = collect();
    if (result.errors) {
      var first = null;
      for (var i = 0; i < result.errors.length; i++) {
        var host = showFieldError(result.errors[i][0], result.errors[i][1]);
        if (!first) first = host;
      }
      if (first && first.scrollIntoView) {
        first.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      status.textContent = "Tem campo pra ajustar antes de enviar.";
      return;
    }

    sending = true;
    button.disabled = true;
    button.textContent = "Enviando...";
    status.textContent = "Enviando a aplicação.";

    fetch(ENDPOINT, {
      method: "POST",
      headers: {
        apikey: ANON,
        Authorization: "Bearer " + ANON,
        "Content-Type": "application/json",
        Prefer: "return=minimal"
      },
      body: JSON.stringify(result.payload)
    })
      .then(function (response) {
        if (response.status !== 201) {
          showFail(false);
          return;
        }
        try {
          if (typeof window.fbq === "function") window.fbq("track", "Lead");
        } catch (err) {}
        showSuccess();
        sending = true;
      })
      .catch(function () {
        showFail(true);
      })
      .then(function () {
        if (sucesso.hidden) {
          sending = false;
          button.disabled = false;
          button.textContent = "Tentar de novo";
        }
      });
  });
})();
