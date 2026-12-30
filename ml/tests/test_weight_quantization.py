import numpy as np
import onnx
import pytest
from ikimono_scan_ml.weight_quantization import quantize_weights
from onnx import TensorProto, helper, numpy_helper
from onnx.reference import ReferenceEvaluator


def _export(path, *, transpose=1, weight=0.51):
    graph = helper.make_graph(
        [
            helper.make_node("Conv", ["image", "conv"], ["map"]),
            helper.make_node("Flatten", ["map"], ["features"]),
            helper.make_node("Gemm", ["features", "head", "bias"], ["logits"], transB=transpose),
        ],
        "classifier",
        [helper.make_tensor_value_info("image", TensorProto.FLOAT, [1, 1, 1, 1])],
        [helper.make_tensor_value_info("logits", TensorProto.FLOAT, [1, 2])],
        [
            numpy_helper.from_array(np.array([0.5, -2], np.float32).reshape(2, 1, 1, 1), "conv"),
            numpy_helper.from_array(np.array([[1, weight], [0, 0]], np.float32), "head"),
            numpy_helper.from_array(np.array([0.2, 0.8], np.float32), "bias"),
        ],
    )
    # ReferenceEvaluator implements per-axis DequantizeLinear starting at opset 19.
    onnx.save(helper.make_model(graph, opset_imports=[helper.make_opsetid("", 19)]), path)


def test_quantization_preserves_classifier_interface_and_zero_channels(tmp_path):
    path = tmp_path / "model.onnx"
    _export(path)
    feeds = {"image": np.ones((1, 1, 1, 1), np.float32)}
    expected = ReferenceEvaluator(str(path)).run(["logits"], feeds)[0]

    quantize_weights(path)

    model = onnx.load(path)
    assert [node.op_type for node in model.graph.node].count("DequantizeLinear") == 2
    tensors = {w.name: numpy_helper.to_array(w) for w in model.graph.initializer}
    assert tensors["conv.q"].dtype == tensors["head.q"].dtype == np.int8
    assert (tensors["conv.scale"] == np.array([0.5, 2], np.float32) / 127).all()
    assert tensors["bias"].dtype == np.float32
    actual = ReferenceEvaluator(model).run(["logits"], feeds)[0]
    assert actual.dtype == np.float32
    np.testing.assert_allclose(actual, expected, atol=0.01)


@pytest.mark.parametrize("kwargs", [{"transpose": 0}, {"weight": float("nan")}])
def test_invalid_weights_leave_the_export_untouched(tmp_path, kwargs):
    path = tmp_path / "model.onnx"
    _export(path, **kwargs)
    before = path.read_bytes()

    with pytest.raises(ValueError):
        quantize_weights(path)
    assert path.read_bytes() == before
