"""Offline development tool. Pass a JVNV F1 or F2 directory and a local copy of
ku-nlp/deberta-v2-large-japanese-char-wwm. See THIRD-PARTY-NOTICES.md.
"""
import argparse
from pathlib import Path

import torch
from scipy.io.wavfile import write
from style_bert_vits2.constants import Languages
from style_bert_vits2.nlp import bert_models
from style_bert_vits2.tts_model import TTSModel


def main():
    args = argparse.ArgumentParser()
    args.add_argument("model", type=Path)
    args.add_argument("bert", type=Path)
    args.add_argument("output", type=Path)
    args.add_argument("--text")
    args.add_argument("--preset", choices=["movie", "relaxed", "neutral"], default="movie")
    options = args.parse_args()
    torch.manual_seed(42)
    torch.set_num_threads(4)
    bert_models.load_model(Languages.JP, str(options.bert))
    bert_models.load_tokenizer(Languages.JP, str(options.bert))
    voice = TTSModel(
        model_path=options.model / ("jvnv-F2_e166_s20000.safetensors" if options.preset == "neutral"
                                    else "jvnv-F1-jp_e160_s14000.safetensors"),
        config_path=options.model / "config.json",
        style_vec_path=options.model / "style_vectors.npy",
        device="cpu",
    )
    text, settings = "昨日、映画を見ました。", {}
    if options.preset != "movie":
        voice.load()
        if options.preset == "relaxed":
            torch.manual_seed(22)
            text, settings = "昨日映画を見ました…", dict(length=1.22, sdp_ratio=0.4)
        else:
            torch.manual_seed(17)
            text, settings = "昨日映画を見ました。", dict(length=1.12)
    rate, audio = voice.infer(text=options.text or text, language=Languages.JP,
                              style="Neutral", **settings)
    write(options.output, rate, audio)


if __name__ == "__main__":
    main()
