# SPDX-License-Identifier: Apache-2.0
# Writes fixtures/model/e5-reference.json: token ids and mean-pooled unit vectors from the published model, made by the
# reference libraries (transformers, PyTorch), to check the page's own tokenizer and encoder against. Offline, by hand:
#   python tools/model/reference.py <model folder> fixtures/model/e5-reference.json
# These libraries are used here only; nothing of them is in the page.
import json, sys, torch
from transformers import AutoTokenizer, AutoModel
d = sys.argv[1]
tok = AutoTokenizer.from_pretrained(d); model = AutoModel.from_pretrained(d).eval()
texts = [
  "query: 3분기 매출 목표는 어디 있어?",
  "passage: 3분기 매출이 목표를 넘었다. 김민수 담당.",
  "passage: 신규 고객 매출 비중이 늘었다",
  "query: how many hiring files are there?",
  "passage: Offer letters go out next week; interviews are scheduled.",
  "passage: 백엔드 개발자 2명을 채용한다",
  "passage: VPN 접속 기록을 점검했다   (MFA 적용)",
  "passage: ＡＰＩ　rate limit을 올린다 — ① release notes",
  "passage: Ｃａｆé naïve coöperation ﬁle ½ ™ …",
  "passage: 회의록_2025-03-07 (최종_진짜최종).docx",
  "passage: 😀 emoji and 漢字 한자 混合 text",
  "passage: é combining and ㄱㅏ jamo",
  "query: 예산",
  "passage: " + "매출 보고서 " * 60,
]
out = []
with torch.no_grad():
  for t in texts:
    enc = tok(t, truncation=True, max_length=512, return_tensors="pt")
    h = model(**enc).last_hidden_state[0]
    v = h.mean(0); v = v / v.norm()
    out.append({"text": t, "ids": enc["input_ids"][0].tolist(), "vector": [round(float(x), 6) for x in v]})
json.dump({"model": "intfloat/multilingual-e5-small", "pooling": "mean", "cases": out}, open(sys.argv[2], "w"), ensure_ascii=False)
print(len(out), [len(c["ids"]) for c in out])
