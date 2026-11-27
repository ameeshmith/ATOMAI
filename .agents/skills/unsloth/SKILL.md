---
name: unsloth
description: >-
  Fine-tune, optimize, and export open-weight LLMs using Unsloth (LoRA/QLoRA,
  SFT, GRPO/DPO, GGUF/Ollama/vLLM export) and connect local models to Atom AI.
---

# Unsloth Fine-Tuning & Local Model Skill

Use this skill when the user wants to fine-tune an LLM with Unsloth, prepare datasets, run LoRA/QLoRA/GRPO training, export models to GGUF/Ollama/vLLM, or serve a fine-tuned model for Atom AI.

## 1. Environment & Installation

Unsloth requires Python 3.10–3.12, PyTorch with CUDA, and `unsloth`:

```powershell
# Using uv (recommended on OneDrive/Windows with --link-mode=copy)
uv pip install --link-mode=copy unsloth

# Or standard pip
pip install unsloth
```

## 2. Standard QLoRA Fine-Tuning Workflow

1. **Load Base Model & Tokenizer**:
   ```python
   from unsloth import FastLanguageModel

   model, tokenizer = FastLanguageModel.from_pretrained(
       model_name="unsloth/Llama-3.2-3B-Instruct-bnb-4bit",
       max_seq_length=2048,
       dtype=None,
       load_in_4bit=True,
   )
   ```

2. **Attach LoRA Adapters**:
   ```python
   model = FastLanguageModel.get_peft_model(
       model,
       r=16,
       target_modules=[
           "q_proj", "k_proj", "v_proj", "o_proj",
           "gate_proj", "up_proj", "down_proj",
       ],
       lora_alpha=16,
       lora_dropout=0,
       bias="none",
       use_gradient_checkpointing="unsloth",
       random_state=42,
   )
   ```

3. **Format Dataset & Train with `SFTTrainer`**:
   - Format prompts using `tokenizer.apply_chat_template(...)`.
   - Use `trl.SFTTrainer` with `SFTConfig(per_device_train_batch_size=2, gradient_accumulation_steps=4, learning_rate=2e-4, max_steps=60, fp16=not is_bfloat16_supported(), bf16=is_bfloat16_supported(), optim="adamw_8bit")`.
   - For assistant-only loss masking, wrap with `unsloth.chat_templates.train_on_responses_only`.

4. **Inference & Export**:
   - Enable fast inference: `FastLanguageModel.for_inference(model)`
   - Export to GGUF (for Ollama / llama.cpp):
     ```python
     model.save_pretrained_gguf("model_gguf", tokenizer, quantization_method="q4_k_m")
     ```
   - Export merged 16-bit weights (for vLLM):
     ```python
     model.save_pretrained_merged("model_merged", tokenizer, save_method="merged_16bit")
     ```

## 3. Using with Atom AI

To use a locally served Unsloth model (via vLLM or Ollama's OpenAI-compatible server) with Atom AI:
- Start the local OpenAI-compatible server (e.g., `vllm serve ./model_merged --port 8001` or `ollama serve`).
- Point `OPENAI_API_KEY` / `OPENAI_MODEL` (or custom `base_url`) in `backend/app/services/orchestrator.py` to your local endpoint.
