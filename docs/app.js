const $ = id => document.getElementById(id);
let rubric = [];
const status = message => { $("status").textContent = message; };
function node(tag, text, cls) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (cls) el.className = cls;
  return el;
}
function buildRubric() {
  const next = $("criteria").value.split(",").map(x => x.trim()).filter(Boolean);
  if (!next.length || next.length > 10 || new Set(next).size !== next.length || next.some(x => x.length > 80)) {
    status("Use 1–10 unique criteria, up to 80 characters each."); return false;
  }
  rubric = next;
  $("scoreRows").replaceChildren();
  rubric.forEach((name, i) => {
    const row = node("div", undefined, "score");
    row.append(node("strong", name));
    ["a", "b"].forEach(side => {
      const label = node("label", side.toUpperCase());
      const select = node("select");
      select.id = "score_" + side + "_" + i;
      for(let n=1;n<=5;n++) { const option = node("option", String(n)); option.value=n; select.append(option); }
      select.value = "3"; label.append(select); row.append(label);
    });
    $("scoreRows").append(row);
  });
  status(""); return true;
}
$("rubric").addEventListener("click", buildRubric);
$("sample").addEventListener("click", () => {
  $("prompt").value = "Explain why the sky appears blue in two sentences.";
  $("model_a").value = "Example model A";
  $("model_b").value = "Example model B";
  $("answer_a").value = "Air molecules scatter shorter blue wavelengths of sunlight more strongly than longer red wavelengths. This scattered light reaches our eyes from across the sky.";
  $("answer_b").value = "The sky is blue because it reflects the color of the ocean.";
  $("notes").value = "";
  document.querySelectorAll('input[name="preference"]').forEach(x=>x.checked=false);
  status("Synthetic example loaded. Score each answer yourself.");
});
async function request(path, options) {
  const response = await demoFetch(path, options);
  if (!response.ok) {
    const error = await response.json().catch(()=>({}));
    throw new Error(typeof error.detail === "string" ? error.detail : "Request failed ("+response.status+"). Check the fields.");
  }
  return response.json();
}
$("review").addEventListener("submit", async event => {
  event.preventDefault();
  if ($("criteria").value.split(",").map(x=>x.trim()).filter(Boolean).join(",") !== rubric.join(",")) {
    status("Apply the edited rubric before saving."); return;
  }
  const scores = side => Object.fromEntries(rubric.map((name,i)=>[name,Number($("score_"+side+"_"+i).value)]));
  const data = Object.fromEntries(["prompt","model_a","model_b","answer_a","answer_b","notes"].map(id=>[id,$(id).value]));
  Object.assign(data,{criteria:rubric,scores_a:scores("a"),scores_b:scores("b"),preference:document.querySelector('input[name="preference"]:checked').value});
  const submit = event.submitter;
  if(submit) submit.disabled = true;
  try {
    await request("/api/evaluations",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
    status("Evaluation saved."); await refresh();
  } catch(e) {status(e.message);}
  finally {if(submit) submit.disabled=false;}
});
async function refresh() {
  const [stats, history] = await Promise.all([request("/api/stats"),request("/api/evaluations")]);
  $("total").textContent = stats.total;
  $("models").textContent = stats.models.length;
  $("decisive").textContent = (stats.preferences.A || 0)+(stats.preferences.B || 0);
  $("performance").replaceChildren();
  if(!stats.models.length) $("performance").append(node("p","No scores yet. Save your first comparison.","muted"));
  stats.models.forEach(model=>{
    const row=node("div",undefined,"model-row");
    row.append(node("strong",model.name+" — "+model.mean_score.toFixed(2)+" / 5"));
    const meter=node("div",undefined,"meter"), fill=node("div");
    fill.style.width=(model.mean_score/5*100)+"%"; meter.append(fill);
    row.append(meter,node("small",model.score_count+" criterion scores · "+model.wins+" wins"));
    $("performance").append(row);
  });
  $("history").replaceChildren();
  if(!history.length) $("history").append(node("p","No saved reviews.","muted"));
  history.forEach(item=>{
    const row=node("details",undefined,"history-row");
    row.append(node("summary","#"+item.id+" · "+item.model_a+" vs "+item.model_b+" · "+item.preference));
    row.append(node("p",item.prompt),node("p","A: "+item.answer_a),node("p","B: "+item.answer_b),
      node("p","Scores: "+item.criteria.map(c=>c+" "+item.scores_a[c]+"/"+item.scores_b[c]).join(" · ")),
      node("p",item.notes||"No notes"),node("small",new Date(item.created_at).toLocaleString()));
    $("history").append(row);
  });
}
buildRubric(); refresh().catch(e=>status(e.message));
