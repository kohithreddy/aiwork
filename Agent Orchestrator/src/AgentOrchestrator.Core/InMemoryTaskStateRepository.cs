using System.Collections.Concurrent;
using AgentOrchestrator.Contracts;

namespace AgentOrchestrator.Core;

public sealed class InMemoryTaskStateRepository : ITaskStateRepository
{
    private readonly ConcurrentDictionary<string, Lazy<Task<ResultContractV1>>> _operations =
        new(StringComparer.Ordinal);

    public Task<ResultContractV1> ExecuteOnceAsync(
        string idempotencyKey,
        Func<Task<ResultContractV1>> operation)
    {
        var lazy = _operations.GetOrAdd(
            idempotencyKey,
            _ => new Lazy<Task<ResultContractV1>>(
                operation,
                LazyThreadSafetyMode.ExecutionAndPublication));

        return AwaitAndEvictFailedAsync(idempotencyKey, lazy);
    }

    private async Task<ResultContractV1> AwaitAndEvictFailedAsync(
        string key,
        Lazy<Task<ResultContractV1>> operation)
    {
        try
        {
            return await operation.Value.ConfigureAwait(false);
        }
        catch
        {
            _operations.TryRemove(
                new KeyValuePair<string, Lazy<Task<ResultContractV1>>>(key, operation));
            throw;
        }
    }
}
