import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { failure } from "../lib/api";
export function useLoad(loader) {
  const [data, setData] = useState(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  const serial = useRef(0);
  const reload = useCallback(async () => {
    const ticket = ++serial.current;
    setLoading(true);
    setError("");
    try {
      const result = await loader();
      if (ticket === serial.current) setData(result);
    } catch (e) {
      if (ticket === serial.current) {
        setData(null);
        setError(failure(e));
      }
    } finally {
      if (ticket === serial.current) setLoading(false);
    }
  }, [loader]);
  useFocusEffect(
    useCallback(() => {
      reload();
      return () => {
        serial.current++;
      };
    }, [reload]),
  );
  return { data, error, loading, reload };
}
