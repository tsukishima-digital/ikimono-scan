"""Store the browser classifier's convolution and linear weights as signed int8."""

from pathlib import Path

import numpy as np
import onnx
from onnx import helper, numpy_helper


def quantize_weights(model_path: Path) -> None:
    """Use symmetric per-output-channel scales. Inputs and computation stay float32."""
    model = onnx.load(model_path)
    graph = model.graph
    weights = {}
    for node in graph.node:
        if node.op_type not in ("Conv", "Gemm"):
            continue
        if node.op_type == "Gemm" and not any(
            attr.name == "transB" and attr.i == 1 for attr in node.attribute
        ):
            raise ValueError("Expected the classifier's Gemm weights to have transB=1")
        weights[node.input[1]] = 4 if node.op_type == "Conv" else 2

    tensors = []
    decoders = []
    for tensor in graph.initializer:
        name = tensor.name
        if name not in weights:
            tensors.append(tensor)
            continue
        values = numpy_helper.to_array(tensor)
        if (
            values.ndim != weights[name]
            or values.dtype != np.float32
            or not np.isfinite(values).all()
        ):
            raise ValueError(f"Expected finite float32 weights for {name}")
        axes = tuple(range(1, values.ndim))
        scale = np.maximum(np.max(np.abs(values), axis=axes) / np.float32(127), np.float32(1e-12))
        normalized = values / scale.reshape((-1,) + (1,) * (values.ndim - 1))
        quantized = np.rint(normalized).clip(-127, 127).astype(np.int8)
        inputs = [name + suffix for suffix in (".q", ".scale", ".zero")]
        tensors.extend(
            numpy_helper.from_array(array, key)
            for array, key in zip(
                (quantized, scale, np.zeros_like(scale, dtype=np.int8)), inputs, strict=True
            )
        )
        decoders.append(
            helper.make_node("DequantizeLinear", inputs, [name], axis=0, name=name + ".dq")
        )

    if not decoders or len(decoders) != len(weights):
        raise ValueError("Expected constant Conv or Gemm weights in the exported model")
    del graph.initializer[:]
    graph.initializer.extend(tensors)
    nodes = decoders + list(graph.node)
    del graph.node[:]
    graph.node.extend(nodes)
    onnx.checker.check_model(model)
    onnx.save(model, model_path)
