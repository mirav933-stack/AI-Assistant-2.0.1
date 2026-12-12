# Kaggle GPU path for Wan 2.2

## Быстрая проверка оборудования

Перед загрузкой тяжёлых моделей импортируй в Kaggle готовый [диагностический ноутбук](../notebooks/kaggle_gpu_diagnostics.ipynb). Он проверяет тип GPU, объём VRAM, доступность CUDA и свободное место, затем сохраняет `ai-assistant-gpu-report.json`. Ноутбук не скачивает модели и не запускает генерацию. Скачай JSON-отчёт из панели Output Kaggle, открой AI Assistant → AI-видеостудия, нажми **Загрузить отчёт о GPU** и выбери файл. Студия покажет название GPU, объём VRAM, версию CUDA и рекомендацию по оборудованию.

This is an experimental, free-quota path for producing a video and importing the MP4 into AI Assistant 2.0.1. Kaggle is a notebook runtime, not a permanent GPU API endpoint. A notebook session can stop; generated files should be downloaded before the session ends.

## Важное замечание о стороннем примере

Репозиторий [szchengmi/kaggle-wan22-t2v](https://github.com/szchengmi/kaggle-wan22-t2v) — исследовательская находка, а не проверенный способ подключения. При проверке его текущего `generate_15s.py` обнаружено, что он отправляет в ComfyUI `/prompt` граф с `widgets_values` и массивом `links` (формат интерфейса), тогда как API endpoint ожидает API-format workflow с `inputs`. Поэтому этот скрипт нельзя считать рабочим импортируемым workflow для AI Assistant 2.0.1 без исправления и теста. Не запускай его вслепую и не загружай в него секреты.

## Current limits

- Kaggle documents a weekly GPU quota of 30 hours, sometimes more when capacity allows. The exact accelerator and available quota are shown in the user's Kaggle account and may vary.
- Do not assume every Kaggle account receives a T4. First run `!nvidia-smi` and inspect the actual accelerator.
- Alibaba's official Wan 2.2 TI2V-5B instructions specify at least 24 GB VRAM for the standard 720p inference command. Many free notebook GPUs have less memory.
- A community experiment claims a quantized GGUF workflow on a 16 GB T4, but it is not an official Wan implementation and has not been validated by this project. Treat its notebook as experimental; inspect the cells before running them and do not enter API keys or passwords into it.

## Start a free GPU session

1. Open [Kaggle Notebooks](https://www.kaggle.com/code) and sign in.
2. Create a new notebook.
3. In Notebook settings, select a GPU accelerator if one is offered. Check the displayed weekly quota.
4. Run this first cell:

```python
!nvidia-smi
import torch
print("CUDA available:", torch.cuda.is_available())
if torch.cuda.is_available():
    print("GPU:", torch.cuda.get_device_name(0))
    print("VRAM GiB:", round(torch.cuda.get_device_properties(0).total_memory / 1024**3, 2))
```

5. If the GPU has 24 GB or more, follow the official [Wan 2.2 TI2V-5B instructions](https://huggingface.co/Wan-AI/Wan2.2-TI2V-5B) and official [Wan2.2 repository](https://github.com/Wan-Video/Wan2.2).
6. If the GPU has 16 GB, do not run the official full-precision workflow expecting it to fit. A quantized GGUF route may work with low-memory settings, but performance and compatibility depend on the exact notebook, model files, and ComfyUI node versions. One community experiment is [kaggle-wan22-t2v](https://github.com/szchengmi/kaggle-wan22-t2v); it is provided as an unverified reference, not a guaranteed one-click setup.
7. Save the generated MP4 to `/kaggle/working/`, then use Kaggle's file browser to download it before the session expires.

## Import the result into AI Assistant

1. Open [AI Assistant 2.0.1](https://aiassistant201.vercel.app/).
2. Open **AI-видеостудия**.
3. Expand the GPU / ComfyUI area and choose **Загрузить готовый ролик из Kaggle**.
4. Select the downloaded MP4. It will appear in the studio preview and can be played or downloaded.

## Подключение собственного движка AI Assistant через ComfyUI

В AI Assistant → AI-видеостудия → «Подключить собственный GPU через ComfyUI» можно использовать не только вручную вставленный JSON, но и кнопку **«Загрузить workflow JSON»**. В ComfyUI открой подходящий video workflow, экспортируй его через **Save (API Format)** и загрузи полученный JSON в приложение. В позитивный prompt вставь `{{PROMPT}}`, в negative prompt — `{{NEGATIVE_PROMPT}}`. Для image-to-video выбери режим **Фото → видео**, загрузи JPG/PNG/WEBP (до 20 МБ) и укажи `{{IMAGE_FILENAME}}` в поле узла LoadImage. При использовании текста диктора добавь `{{NARRATION}}` в совместимый узел workflow; само наличие текста не создаёт звук — для этого граф должен содержать TTS/audio и mux-узлы.

После запуска движок проверяет ComfyUI, отправляет задачу в `/prompt`, отслеживает очередь и историю, скачивает готовые файлы через авторизованный `/view` и показывает видео прямо в студии. Для защищённого ComfyUI укажи Bearer token на время текущей вкладки; он не сохраняется в localStorage. Кнопка остановки прекращает отслеживание в браузере, но не гарантирует остановку уже выполняющейся GPU-задачи.

Официальная инструкция HunyuanVideo-1.5 для ComfyUI и репакетированные веса: [ComfyUI guide](https://github.com/Tencent-Hunyuan/HunyuanVideo-1.5/blob/main/ComfyUI/README.md), [модели](https://huggingface.co/Comfy-Org/HunyuanVideo_1.5_repackaged), [workflow templates](https://github.com/Comfy-Org/workflow_templates/tree/main/templates). Официальный исходный проект указывает минимум 14 ГБ VRAM при offloading; конкретный ComfyUI workflow может требовать больше. Проверяй GPU и свободное место до загрузки больших весов.

## Persistent ComfyUI API

To send jobs directly from the app, use a separately hosted ComfyUI server with a reachable HTTPS endpoint and CORS configured for the app origin. Kaggle notebook sessions are temporary and should not be exposed as a permanent public API. Do not publish an unauthenticated GPU endpoint.

## Sources

- [Kaggle: Efficient GPU usage and weekly quota](https://www.kaggle.com/docs/efficient-gpu-usage)
- [Wan 2.2 TI2V-5B official model card and VRAM requirement](https://huggingface.co/Wan-AI/Wan2.2-TI2V-5B)
- [Wan 2.2 official repository](https://github.com/Wan-Video/Wan2.2)
