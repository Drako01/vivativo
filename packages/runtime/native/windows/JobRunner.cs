// Windows 10+ native Job Object supervisor. Built explicitly, never at activation.
using System;
using System.ComponentModel;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

internal static class JobRunner
{
    private const uint KillOnClose = 0x2000;
    private const uint Suspended = 4;
    private const uint ExtendedStartup = 0x80000;
    private const uint NoWindow = 0x08000000;
    private const uint UseStdHandles = 0x100;
    private const uint WaitObject = 0;
    private const uint WaitTimeout = 258;
    private const uint DuplicateSameAccess = 2;
    private static volatile bool cancelled;

    [StructLayout(LayoutKind.Sequential)]
    private struct BasicLimits
    {
        public long PerProcessTime, PerJobTime;
        public uint Flags;
        public UIntPtr MinWorkingSet, MaxWorkingSet;
        public uint ActiveProcessLimit;
        public UIntPtr Affinity;
        public uint PriorityClass, SchedulingClass;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct IoCounters
    {
        public ulong ReadOperations, WriteOperations, OtherOperations;
        public ulong ReadBytes, WriteBytes, OtherBytes;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct ExtendedLimits
    {
        public BasicLimits Basic;
        public IoCounters Io;
        public UIntPtr ProcessMemory, JobMemory, PeakProcessMemory, PeakJobMemory;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct Accounting
    {
        public long TotalUser, TotalKernel, PeriodUser, PeriodKernel;
        public uint Faults, TotalProcesses, ActiveProcesses, TerminatedProcesses;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct Startup
    {
        public uint Size;
        public IntPtr Reserved, Desktop, Title;
        public uint X, Y, XSize, YSize, XChars, YChars, Fill, Flags;
        public ushort Show, ReservedSize;
        public IntPtr Reserved2, Input, Output, Error;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct StartupEx
    {
        public Startup Info;
        public IntPtr Attributes;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct ProcessInfo
    {
        public IntPtr Process, Thread;
        public uint ProcessId, ThreadId;
    }

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern IntPtr CreateJobObject(IntPtr security, string name);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool SetInformationJobObject(
        IntPtr job, int kind, ref ExtendedLimits info, uint size);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool QueryInformationJobObject(
        IntPtr job, int kind, out Accounting info, uint size, IntPtr returned);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool TerminateJobObject(IntPtr job, uint code);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool InitializeProcThreadAttributeList(
        IntPtr list, int count, int flags, ref IntPtr size);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool UpdateProcThreadAttribute(
        IntPtr list, uint flags, IntPtr attribute, IntPtr value,
        IntPtr size, IntPtr previous, IntPtr returned);

    [DllImport("kernel32.dll")]
    private static extern void DeleteProcThreadAttributeList(IntPtr list);

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern bool CreateProcess(
        string application, StringBuilder command, IntPtr processSecurity,
        IntPtr threadSecurity, bool inherit, uint flags, IntPtr environment,
        string cwd, ref StartupEx startup, out ProcessInfo process);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern uint ResumeThread(IntPtr thread);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern uint WaitForSingleObject(IntPtr handle, uint timeout);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool GetExitCodeProcess(IntPtr process, out uint code);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool CloseHandle(IntPtr handle);

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern IntPtr CreateFile(string name, uint access, uint share,
        IntPtr security, uint disposition, uint flags, IntPtr template);

    [DllImport("kernel32.dll")]
    private static extern IntPtr GetCurrentProcess();

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern IntPtr GetStdHandle(int id);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool DuplicateHandle(
        IntPtr sourceProcess, IntPtr source, IntPtr targetProcess,
        out IntPtr target, uint access, bool inherit, uint options);

    private static void Check(bool ok)
    {
        if (!ok) throw new Win32Exception(Marshal.GetLastWin32Error());
    }

    private static void Close(IntPtr handle)
    {
        if (handle != IntPtr.Zero && handle != new IntPtr(-1)) CloseHandle(handle);
    }

    private static IntPtr Duplicate(IntPtr handle)
    {
        IntPtr copy;
        IntPtr self = GetCurrentProcess();
        Check(DuplicateHandle(self, handle, self, out copy, 0, true, DuplicateSameAccess));
        return copy;
    }

    // MS CRT-compatible argument quoting. No cmd.exe or PowerShell interpretation.
    private static string Quote(string value)
    {
        var result = new StringBuilder("\"");
        int slashes = 0;
        foreach (char c in value)
        {
            if (c == '\\') { slashes++; continue; }
            if (c == '"') result.Append('\\', slashes * 2 + 1);
            else result.Append('\\', slashes);
            result.Append(c);
            slashes = 0;
        }
        result.Append('\\', slashes * 2);
        return result.Append('"').ToString();
    }

    private static void MonitorParent()
    {
        try { Console.OpenStandardInput().ReadByte(); }
        catch (IOException) { }
        finally { cancelled = true; }
    }

    private static void EmptyJob(IntPtr job)
    {
        Check(TerminateJobObject(job, 1));
        for (int i = 0; i < 100; i++)
        {
            Accounting accounting;
            Check(QueryInformationJobObject(job, 1, out accounting,
                (uint)Marshal.SizeOf(typeof(Accounting)), IntPtr.Zero));
            if (accounting.ActiveProcesses == 0) return;
            Thread.Sleep(50);
        }
        throw new InvalidOperationException("job-drain-timeout");
    }

    private static int Run(string[] args)
    {
        if (args.Length < 1 || !Path.IsPathRooted(args[0]) ||
            !String.Equals(Path.GetExtension(args[0]), ".exe", StringComparison.OrdinalIgnoreCase))
            return 125;
        var command = new StringBuilder();
        foreach (string arg in args)
        {
            if (command.Length > 0) command.Append(' ');
            command.Append(Quote(arg));
        }
        if (command.Length >= 32767) return 125;

        IntPtr job = IntPtr.Zero, list = IntPtr.Zero, handles = IntPtr.Zero;
        IntPtr jobValue = IntPtr.Zero, input = IntPtr.Zero;
        IntPtr output = IntPtr.Zero, error = IntPtr.Zero;
        bool initialized = false;
        ProcessInfo process = new ProcessInfo();
        try
        {
            job = CreateJobObject(IntPtr.Zero, null);
            Check(job != IntPtr.Zero);
            var limits = new ExtendedLimits();
            limits.Basic.Flags = KillOnClose;
            Check(SetInformationJobObject(job, 9, ref limits,
                (uint)Marshal.SizeOf(typeof(ExtendedLimits))));

            // A private NUL input prevents descendants from holding the supervisor pipe.
            IntPtr nul = CreateFile("NUL", 0x80000000, 3, IntPtr.Zero, 3, 0, IntPtr.Zero);
            Check(nul != new IntPtr(-1));
            try { input = Duplicate(nul); }
            finally { Close(nul); }
            output = Duplicate(GetStdHandle(-11));
            error = Duplicate(GetStdHandle(-12));
            handles = Marshal.AllocHGlobal(IntPtr.Size * 3);
            Marshal.WriteIntPtr(handles, 0, input);
            Marshal.WriteIntPtr(handles, IntPtr.Size, output);
            Marshal.WriteIntPtr(handles, IntPtr.Size * 2, error);
            jobValue = Marshal.AllocHGlobal(IntPtr.Size);
            Marshal.WriteIntPtr(jobValue, job);

            IntPtr size = IntPtr.Zero;
            InitializeProcThreadAttributeList(IntPtr.Zero, 2, 0, ref size);
            Check(size != IntPtr.Zero);
            list = Marshal.AllocHGlobal(size);
            Check(InitializeProcThreadAttributeList(list, 2, 0, ref size));
            initialized = true;
            // HANDLE_LIST and JOB_LIST: atomic membership at process creation.
            Check(UpdateProcThreadAttribute(list, 0, new IntPtr(0x20002),
                handles, new IntPtr(IntPtr.Size * 3), IntPtr.Zero, IntPtr.Zero));
            Check(UpdateProcThreadAttribute(list, 0, new IntPtr(0x2000D),
                jobValue, new IntPtr(IntPtr.Size), IntPtr.Zero, IntPtr.Zero));

            var startup = new StartupEx();
            startup.Info.Size = (uint)Marshal.SizeOf(typeof(StartupEx));
            startup.Info.Flags = UseStdHandles;
            startup.Info.Input = input;
            startup.Info.Output = output;
            startup.Info.Error = error;
            startup.Attributes = list;
            var monitor = new Thread(MonitorParent);
            monitor.IsBackground = true;
            monitor.Start();
            if (cancelled) return 130;

            Check(CreateProcess(args[0], command, IntPtr.Zero, IntPtr.Zero, true,
                Suspended | ExtendedStartup | NoWindow, IntPtr.Zero,
                null, ref startup, out process));
            if (cancelled) { EmptyJob(job); return 130; }
            Check(ResumeThread(process.Thread) != UInt32.MaxValue);

            while (!cancelled)
            {
                uint wait = WaitForSingleObject(process.Process, 50);
                if (wait == WaitObject)
                {
                    uint code;
                    Check(GetExitCodeProcess(process.Process, out code));
                    EmptyJob(job);
                    return unchecked((int)code);
                }
                Check(wait == WaitTimeout);
            }
            EmptyJob(job);
            return 130;
        }
        finally
        {
            // The non-inherited job handle also covers supervisor crashes.
            Close(job);
            Close(process.Thread);
            Close(process.Process);
            Close(input);
            Close(output);
            Close(error);
            if (initialized) DeleteProcThreadAttributeList(list);
            if (list != IntPtr.Zero) Marshal.FreeHGlobal(list);
            if (handles != IntPtr.Zero) Marshal.FreeHGlobal(handles);
            if (jobValue != IntPtr.Zero) Marshal.FreeHGlobal(jobValue);
        }
    }

    public static int Main(string[] args)
    {
        try { return Run(args); }
        catch (Exception error)
        {
            Console.Error.WriteLine("vivativo-job-runner: " + error.GetType().Name);
            return 125;
        }
    }
}
