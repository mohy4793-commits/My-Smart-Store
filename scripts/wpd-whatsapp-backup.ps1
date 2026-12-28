<#
.SYNOPSIS
  Read-Only Windows Portable Device (WPD/MTP) WhatsApp Backup & Resume Tool.
.DESCRIPTION
  Safely copies WhatsApp or WhatsApp Business storage folders from an Android phone
  connected via USB (MTP / File Transfer) to a local folder using STRICTLY READ-ONLY
  access (GENERIC_READ / STGM_READ). Supports resuming interrupted copies, long paths,
  Arabic/Unicode filenames, and SHA-256 hashing per file.
#>
param(
    [string]$DeviceFilter = "TECNO",
    [string]$SourceRelPath = "Android/media/com.whatsapp.w4b/WhatsApp Business",
    [string]$DestDir = (Join-Path ([Environment]::GetFolderPath('Desktop')) "WhatsApp Business"),
    [string]$LogDir = (Join-Path (Split-Path -Parent $PSScriptRoot) "data\backup-logs")
)

$ErrorActionPreference = "Stop"

$csharpCode = @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.Security.Cryptography;
using System.Text;
using System.Threading;

namespace WpdReadOnlyBackup
{
    [StructLayout(LayoutKind.Sequential)]
    public struct PROPERTYKEY
    {
        public Guid fmtid;
        public uint pid;
        public PROPERTYKEY(string guid, uint p) { fmtid = new Guid(guid); pid = p; }
    }

    [StructLayout(LayoutKind.Explicit, Size = 24)]
    public struct PROPVARIANT
    {
        [FieldOffset(0)] public ushort vt;
        [FieldOffset(2)] public ushort wReserved1;
        [FieldOffset(4)] public ushort wReserved2;
        [FieldOffset(6)] public ushort wReserved3;
        [FieldOffset(8)] public double dblVal;
        [FieldOffset(8)] public long hVal;
        [FieldOffset(8)] public ulong uhVal;
        [FieldOffset(8)] public IntPtr ptrVal;
        [FieldOffset(16)] public IntPtr ptrVal2;
    }

    internal static class NativeMethods
    {
        [DllImport("ole32.dll")]
        public static extern int PropVariantClear(ref PROPVARIANT pvar);
    }

    [ComImport, Guid("a1567595-4c2f-4574-a6fa-ecef917b9a40"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IPortableDeviceManager
    {
        void GetDevices([In, Out, MarshalAs(UnmanagedType.LPArray, ArraySubType = UnmanagedType.LPWStr)] string[] pPnPDeviceIDs, ref uint pcPnPDeviceIDs);
        void RefreshDeviceList();
        void GetDeviceFriendlyName([MarshalAs(UnmanagedType.LPWStr)] string pszPnPDeviceID, [In, Out, MarshalAs(UnmanagedType.LPArray)] char[] pDeviceFriendlyName, ref uint pcchDeviceFriendlyName);
    }
    [ComImport, Guid("0af10cec-2ecd-4b92-9581-34f6ae0637f3")] public class PortableDeviceManager { }

    [ComImport, Guid("625e2df8-6392-4cf0-9ad1-3cfa5f17775c"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IPortableDevice
    {
        void Open([MarshalAs(UnmanagedType.LPWStr)] string pszPnPDeviceID, IPortableDeviceValues pClientInfo);
        void SendCommand(uint dwFlags, IPortableDeviceValues pParameters, out IPortableDeviceValues ppResults);
        void Content(out IPortableDeviceContent ppContent);
        void Capabilities(out IntPtr ppCapabilities);
        void Cancel();
        void Close();
    }
    [ComImport, Guid("f7c0039a-4762-488a-b4b3-760ef9a1ba9b")] public class PortableDeviceFTM { }

    [ComImport, Guid("6848f6f2-3155-4f86-b6f5-263eeeab3143"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IPortableDeviceValues
    {
        void GetCount(ref uint pcelt);
        void GetAt(uint index, ref PROPERTYKEY pKey, out PROPVARIANT pValue);
        void SetValue(ref PROPERTYKEY key, ref PROPVARIANT pValue);
        void GetValue(ref PROPERTYKEY key, out PROPVARIANT pValue);
        void SetStringValue(ref PROPERTYKEY key, [MarshalAs(UnmanagedType.LPWStr)] string Value);
        void GetStringValue(ref PROPERTYKEY key, [MarshalAs(UnmanagedType.LPWStr)] out string pValue);
        void SetUnsignedIntegerValue(ref PROPERTYKEY key, uint Value);
        void GetUnsignedIntegerValue(ref PROPERTYKEY key, out uint pValue);
        void SetSignedIntegerValue(ref PROPERTYKEY key, int Value);
        void GetSignedIntegerValue(ref PROPERTYKEY key, out int pValue);
        void SetUnsignedLargeIntegerValue(ref PROPERTYKEY key, ulong Value);
        void GetUnsignedLargeIntegerValue(ref PROPERTYKEY key, out ulong pValue);
        void SetSignedLargeIntegerValue(ref PROPERTYKEY key, long Value);
        void GetSignedLargeIntegerValue(ref PROPERTYKEY key, out long pValue);
        void SetFloatValue(ref PROPERTYKEY key, float Value);
        void GetFloatValue(ref PROPERTYKEY key, out float pValue);
        void SetErrorValue(ref PROPERTYKEY key, int Value);
        void GetErrorValue(ref PROPERTYKEY key, out int pValue);
        void SetKeyValue(ref PROPERTYKEY key, ref PROPERTYKEY Value);
        void GetKeyValue(ref PROPERTYKEY key, out PROPERTYKEY pValue);
        void SetBoolValue(ref PROPERTYKEY key, int Value);
        void GetBoolValue(ref PROPERTYKEY key, out int pValue);
        void SetIUnknownValue(ref PROPERTYKEY key, [MarshalAs(UnmanagedType.IUnknown)] object pValue);
        void GetIUnknownValue(ref PROPERTYKEY key, [MarshalAs(UnmanagedType.IUnknown)] out object ppValue);
        void SetGuidValue(ref PROPERTYKEY key, ref Guid Value);
        void GetGuidValue(ref PROPERTYKEY key, out Guid pValue);
    }
    [ComImport, Guid("0c15d503-d017-47ce-9016-7b3f978721cc")] public class PortableDeviceValues { }

    [ComImport, Guid("dada2357-e0ad-492e-98db-dd61c53ba353"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IPortableDeviceKeyCollection
    {
        void GetCount(ref uint pcElems);
        void GetAt(uint dwIndex, ref PROPERTYKEY pKey);
        void Add(ref PROPERTYKEY Key);
        void Clear();
        void RemoveAt(uint dwIndex);
    }
    [ComImport, Guid("de2d022d-2480-43be-97f0-d1fa2cf98f4f")] public class PortableDeviceKeyCollection { }

    [ComImport, Guid("10ece955-cf41-4728-bfa0-41eedf1bbf19"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IEnumPortableDeviceObjectIDs
    {
        void Next(uint cObjects, [Out, MarshalAs(UnmanagedType.LPArray, ArraySubType = UnmanagedType.LPWStr, SizeParamIndex = 0)] string[] pObjIDs, ref uint pcFetched);
    }

    [ComImport, Guid("7f6d695c-03df-4439-a809-59266beee3a6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IPortableDeviceProperties
    {
        void GetSupportedProperties([MarshalAs(UnmanagedType.LPWStr)] string pszObjectID, out IPortableDeviceKeyCollection ppKeys);
        void GetPropertyAttributes([MarshalAs(UnmanagedType.LPWStr)] string pszObjectID, ref PROPERTYKEY Key, out IPortableDeviceValues ppAttributes);
        void GetValues([MarshalAs(UnmanagedType.LPWStr)] string pszObjectID, IPortableDeviceKeyCollection pKeys, out IPortableDeviceValues ppValues);
    }

    [ComImport, Guid("fd8878ac-d841-4d17-891c-e6829cdb6934"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IPortableDeviceResources
    {
        void GetSupportedResources([MarshalAs(UnmanagedType.LPWStr)] string pszObjectID, out IPortableDeviceKeyCollection ppKeys);
        void GetResourceAttributes([MarshalAs(UnmanagedType.LPWStr)] string pszObjectID, ref PROPERTYKEY Key, out IPortableDeviceValues ppResourceAttributes);
        void GetStream([MarshalAs(UnmanagedType.LPWStr)] string pszObjectID, ref PROPERTYKEY Key, uint dwMode, ref uint pdwOptimalBufferSize, out IStream ppStream);
    }

    [ComImport, Guid("6a96ed84-7c73-4480-9938-bf5af477d426"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IPortableDeviceContent
    {
        void EnumObjects(uint dwFlags, [MarshalAs(UnmanagedType.LPWStr)] string pszParentObjectID, IPortableDeviceValues pFilter, out IEnumPortableDeviceObjectIDs ppEnum);
        void Properties(out IPortableDeviceProperties ppProperties);
        void Transfer(out IPortableDeviceResources ppResources);
    }

    public class WpdItem
    {
        public string ObjectId;
        public string Name;
        public string RelPath;
        public bool IsFolder;
        public ulong Size;
        public DateTime? Modified;
    }

    public class ReadOnlyCopier : IDisposable
    {
        public static PROPERTYKEY WPD_OBJECT_NAME = new PROPERTYKEY("EF6B490D-5CD8-437A-AFFC-DA8B60EE4A3C", 4);
        public static PROPERTYKEY WPD_OBJECT_CONTENT_TYPE = new PROPERTYKEY("EF6B490D-5CD8-437A-AFFC-DA8B60EE4A3C", 7);
        public static PROPERTYKEY WPD_OBJECT_SIZE = new PROPERTYKEY("EF6B490D-5CD8-437A-AFFC-DA8B60EE4A3C", 11);
        public static PROPERTYKEY WPD_OBJECT_ORIGINAL_FILE_NAME = new PROPERTYKEY("EF6B490D-5CD8-437A-AFFC-DA8B60EE4A3C", 12);
        public static PROPERTYKEY WPD_OBJECT_DATE_MODIFIED = new PROPERTYKEY("EF6B490D-5CD8-437A-AFFC-DA8B60EE4A3C", 19);
        public static PROPERTYKEY WPD_RESOURCE_DEFAULT = new PROPERTYKEY("E81E79BE-34F0-41BF-B53F-F1A06AE87842", 0);

        public static PROPERTYKEY WPD_CLIENT_NAME = new PROPERTYKEY("204D9F0C-2292-4080-9F42-40664E70F859", 2);
        public static PROPERTYKEY WPD_CLIENT_MAJOR_VERSION = new PROPERTYKEY("204D9F0C-2292-4080-9F42-40664E70F859", 3);
        public static PROPERTYKEY WPD_CLIENT_MINOR_VERSION = new PROPERTYKEY("204D9F0C-2292-4080-9F42-40664E70F859", 4);
        public static PROPERTYKEY WPD_CLIENT_REVISION = new PROPERTYKEY("204D9F0C-2292-4080-9F42-40664E70F859", 5);
        public static PROPERTYKEY WPD_CLIENT_DESIRED_ACCESS = new PROPERTYKEY("204D9F0C-2292-4080-9F42-40664E70F859", 9);

        public static readonly Guid WPD_CONTENT_TYPE_FOLDER = new Guid("27E2E392-A111-48E0-AB0C-E17705A05F85");
        public static readonly Guid WPD_CONTENT_TYPE_FUNCTIONAL_OBJECT = new Guid("99ED0160-17FF-4C44-9D98-1D7A6F941921");

        private IPortableDevice _device;
        private IPortableDeviceContent _content;
        private IPortableDeviceProperties _properties;
        private IPortableDeviceResources _resources;
        private IPortableDeviceKeyCollection _keysMeta;
        private IPortableDeviceKeyCollection _keysName;
        private IPortableDeviceKeyCollection _keysNameFb;

        public void OpenReadOnly(string deviceFilter)
        {
            var mgr = (IPortableDeviceManager)new PortableDeviceManager();
            uint count = 0;
            mgr.GetDevices(null, ref count);
            if (count == 0) throw new Exception("No USB MTP portable devices found.");
            var ids = new string[count];
            mgr.GetDevices(ids, ref count);

            string chosenId = null, chosenName = null;
            foreach (var id in ids)
            {
                uint cch = 0;
                mgr.GetDeviceFriendlyName(id, null, ref cch);
                var buf = new char[cch];
                mgr.GetDeviceFriendlyName(id, buf, ref cch);
                string name = new string(buf).TrimEnd('\0');
                if (string.IsNullOrEmpty(deviceFilter) || name.IndexOf(deviceFilter, StringComparison.OrdinalIgnoreCase) >= 0)
                {
                    chosenId = id;
                    chosenName = name;
                    break;
                }
            }
            if (chosenId == null) throw new Exception("No connected device matching: " + deviceFilter);
            Console.WriteLine("[WPD] Connected (READ-ONLY): " + chosenName);

            var ci = (IPortableDeviceValues)new PortableDeviceValues();
            ci.SetStringValue(ref WPD_CLIENT_NAME, "MySmartStoreReadOnlyBackup");
            ci.SetUnsignedIntegerValue(ref WPD_CLIENT_MAJOR_VERSION, 1);
            ci.SetUnsignedIntegerValue(ref WPD_CLIENT_MINOR_VERSION, 0);
            ci.SetUnsignedIntegerValue(ref WPD_CLIENT_REVISION, 0);
            ci.SetUnsignedIntegerValue(ref WPD_CLIENT_DESIRED_ACCESS, 0x80000000u); // GENERIC_READ

            _device = (IPortableDevice)new PortableDeviceFTM();
            _device.Open(chosenId, ci);
            _device.Content(out _content);
            _content.Properties(out _properties);
            _content.Transfer(out _resources);

            _keysMeta = (IPortableDeviceKeyCollection)new PortableDeviceKeyCollection();
            _keysMeta.Add(ref WPD_OBJECT_CONTENT_TYPE);
            _keysMeta.Add(ref WPD_OBJECT_SIZE);
            _keysMeta.Add(ref WPD_OBJECT_DATE_MODIFIED);

            _keysName = (IPortableDeviceKeyCollection)new PortableDeviceKeyCollection();
            _keysName.Add(ref WPD_OBJECT_ORIGINAL_FILE_NAME);

            _keysNameFb = (IPortableDeviceKeyCollection)new PortableDeviceKeyCollection();
            _keysNameFb.Add(ref WPD_OBJECT_NAME);
        }

        public List<string> EnumChildIds(string parentId)
        {
            var result = new List<string>();
            IEnumPortableDeviceObjectIDs en;
            _content.EnumObjects(0, parentId, null, out en);
            try
            {
                const uint batch = 256;
                var buffer = new string[batch];
                while (true)
                {
                    uint fetched = 0;
                    en.Next(batch, buffer, ref fetched);
                    if (fetched == 0) break;
                    for (int i = 0; i < fetched; i++)
                        if (!string.IsNullOrEmpty(buffer[i])) result.Add(buffer[i]);
                }
            }
            finally { Marshal.ReleaseComObject(en); }
            return result;
        }

        public WpdItem GetItemInfo(string objectId, string parentRelPath)
        {
            string name = null;
            Guid contentType = Guid.Empty;
            ulong size = 0;
            DateTime? modTime = null;

            IPortableDeviceValues mv;
            _properties.GetValues(objectId, _keysMeta, out mv);
            try
            {
                try { mv.GetGuidValue(ref WPD_OBJECT_CONTENT_TYPE, out contentType); } catch { }
                bool isDir = (contentType == WPD_CONTENT_TYPE_FOLDER || contentType == WPD_CONTENT_TYPE_FUNCTIONAL_OBJECT);
                if (!isDir) { try { mv.GetUnsignedLargeIntegerValue(ref WPD_OBJECT_SIZE, out size); } catch { } }
                try
                {
                    PROPVARIANT pv = new PROPVARIANT();
                    mv.GetValue(ref WPD_OBJECT_DATE_MODIFIED, out pv);
                    try { if (pv.vt == 7) modTime = DateTime.FromOADate(pv.dblVal); }
                    finally { NativeMethods.PropVariantClear(ref pv); }
                }
                catch { }
            }
            finally { Marshal.ReleaseComObject(mv); }

            IPortableDeviceValues nv;
            _properties.GetValues(objectId, _keysName, out nv);
            try { try { nv.GetStringValue(ref WPD_OBJECT_ORIGINAL_FILE_NAME, out name); } catch { } }
            finally { Marshal.ReleaseComObject(nv); }

            if (string.IsNullOrEmpty(name))
            {
                IPortableDeviceValues fv;
                _properties.GetValues(objectId, _keysNameFb, out fv);
                try { try { fv.GetStringValue(ref WPD_OBJECT_NAME, out name); } catch { } }
                finally { Marshal.ReleaseComObject(fv); }
            }
            if (string.IsNullOrEmpty(name)) name = objectId;

            bool isFolder = (contentType == WPD_CONTENT_TYPE_FOLDER || contentType == WPD_CONTENT_TYPE_FUNCTIONAL_OBJECT);
            string rel = string.IsNullOrEmpty(parentRelPath) ? name : (parentRelPath + "\\" + name);
            return new WpdItem { ObjectId = objectId, Name = name, RelPath = rel, IsFolder = isFolder, Size = size, Modified = modTime };
        }

        public WpdItem ResolvePath(string relPath)
        {
            var storages = EnumChildIds("DEVICE");
            if (storages.Count == 0) throw new Exception("No storage found. Unlock phone & select File Transfer mode.");
            string currentId = storages[0];
            WpdItem current = GetItemInfo(currentId, "");
            string[] parts = relPath.Split(new[] { '/', '\\' }, StringSplitOptions.RemoveEmptyEntries);
            foreach (var part in parts)
            {
                var children = EnumChildIds(currentId);
                WpdItem found = null;
                foreach (var cid in children)
                {
                    var info = GetItemInfo(cid, "");
                    if (string.Equals(info.Name, part, StringComparison.OrdinalIgnoreCase)) { found = info; break; }
                }
                if (found == null) return null;
                current = found;
                currentId = found.ObjectId;
            }
            current.RelPath = "";
            return current;
        }

        public static string ToLongPath(string path)
        {
            if (path.StartsWith(@"\\?\")) return path;
            return @"\\?\" + Path.GetFullPath(path);
        }

        public static string SanitizeRelPath(string relPath)
        {
            var invalid = Path.GetInvalidFileNameChars();
            string[] parts = relPath.Split('\\');
            for (int i = 0; i < parts.Length; i++)
            {
                var sb = new StringBuilder(parts[i].Length);
                foreach (char c in parts[i]) sb.Append(Array.IndexOf(invalid, c) >= 0 ? '_' : c);
                parts[i] = sb.ToString().TrimEnd(' ');
            }
            return string.Join("\\", parts);
        }

        public static string ComputeLocalSha256(string longPath, out ulong size)
        {
            var fi = new FileInfo(longPath);
            size = (ulong)fi.Length;
            using (var sha = SHA256.Create())
            using (var fs = new FileStream(longPath, FileMode.Open, FileAccess.Read, FileShare.Read, 262144))
                return BitConverter.ToString(sha.ComputeHash(fs)).Replace("-", "").ToLowerInvariant();
        }

        public string CopyOneFile(WpdItem item, string destFullPath, out ulong bytesCopied)
        {
            string longDest = ToLongPath(destFullPath);
            string longDir = Path.GetDirectoryName(longDest);
            if (!Directory.Exists(longDir)) Directory.CreateDirectory(longDir);

            if (item.Size == 0)
            {
                using (var fs = new FileStream(longDest, FileMode.Create, FileAccess.Write, FileShare.None)) { }
                if (item.Modified.HasValue) { try { File.SetLastWriteTime(longDest, item.Modified.Value); } catch { } }
                bytesCopied = 0;
                using (var sha = SHA256.Create())
                    return BitConverter.ToString(sha.ComputeHash(new byte[0])).Replace("-", "").ToLowerInvariant();
            }

            uint optBufSize = 0;
            IStream istream;
            _resources.GetStream(item.ObjectId, ref WPD_RESOURCE_DEFAULT, 0, ref optBufSize, out istream);
            try
            {
                int bufSize = Math.Min(4 * 1024 * 1024, (int)Math.Max(optBufSize, 1048576u));
                byte[] buffer = new byte[bufSize];
                ulong total = 0;
                IntPtr pcbReadPtr = Marshal.AllocCoTaskMem(sizeof(int));
                try
                {
                    using (var sha = SHA256.Create())
                    using (var fs = new FileStream(longDest, FileMode.Create, FileAccess.Write, FileShare.None, bufSize))
                    {
                        while (true)
                        {
                            Marshal.WriteInt32(pcbReadPtr, 0);
                            istream.Read(buffer, bufSize, pcbReadPtr);
                            int read = Marshal.ReadInt32(pcbReadPtr);
                            if (read <= 0) break;
                            fs.Write(buffer, 0, read);
                            sha.TransformBlock(buffer, 0, read, null, 0);
                            total += (ulong)read;
                        }
                        sha.TransformFinalBlock(new byte[0], 0, 0);
                        bytesCopied = total;
                        fs.Flush();
                        return BitConverter.ToString(sha.Hash).Replace("-", "").ToLowerInvariant();
                    }
                }
                finally { Marshal.FreeCoTaskMem(pcbReadPtr); }
            }
            finally
            {
                Marshal.ReleaseComObject(istream);
                if (item.Modified.HasValue && File.Exists(longDest))
                {
                    try { File.SetLastWriteTime(longDest, item.Modified.Value); } catch { }
                }
            }
        }

        public void CopyTreeStreaming(string rootObjectId, string destDir, string logDir)
        {
            string longRoot = ToLongPath(destDir);
            if (!Directory.Exists(longRoot)) Directory.CreateDirectory(longRoot);
            if (!Directory.Exists(logDir)) Directory.CreateDirectory(logDir);

            string manifestPath = Path.Combine(logDir, "copy_manifest.tsv");
            var sw = Stopwatch.StartNew();
            int totalFiles = 0, copiedFiles = 0, resumedFiles = 0, failedFiles = 0;
            ulong totalBytes = 0;

            using (var mw = new StreamWriter(manifestPath, false, Encoding.UTF8))
            {
                mw.WriteLine("RelPath\tPhoneSize\tLocalSize\tSha256\tStatus");
                var stack = new Stack<Tuple<string, string>>();
                stack.Push(Tuple.Create(rootObjectId, ""));

                while (stack.Count > 0)
                {
                    var cur = stack.Pop();
                    var childIds = EnumChildIds(cur.Item1);
                    var subFolders = new List<WpdItem>();

                    foreach (var cid in childIds)
                    {
                        var item = GetItemInfo(cid, cur.Item2);
                        string cleanRel = SanitizeRelPath(item.RelPath);
                        if (item.IsFolder)
                        {
                            string targetSubDir = ToLongPath(Path.Combine(destDir, cleanRel));
                            if (!Directory.Exists(targetSubDir)) Directory.CreateDirectory(targetSubDir);
                            subFolders.Add(item);
                        }
                        else
                        {
                            totalFiles++;
                            totalBytes += item.Size;
                            string destFile = Path.Combine(destDir, cleanRel);
                            string longDest = ToLongPath(destFile);

                            if (File.Exists(longDest) && (ulong)new FileInfo(longDest).Length == item.Size)
                            {
                                ulong sz;
                                string sha = ComputeLocalSha256(longDest, out sz);
                                resumedFiles++;
                                mw.WriteLine(string.Format("{0}\t{1}\t{2}\t{3}\tRESUMED", cleanRel, item.Size, sz, sha));
                                continue;
                            }

                            try
                            {
                                ulong doneBytes;
                                string sha = CopyOneFile(item, destFile, out doneBytes);
                                copiedFiles++;
                                mw.WriteLine(string.Format("{0}\t{1}\t{2}\t{3}\tOK", cleanRel, item.Size, doneBytes, sha));
                            }
                            catch (Exception ex)
                            {
                                failedFiles++;
                                mw.WriteLine(string.Format("{0}\t{1}\t0\t\tFAIL:{2}", cleanRel, item.Size, ex.Message));
                            }

                            if (totalFiles % 200 == 0)
                            {
                                Console.WriteLine(string.Format("[PROGRESS] {0} files (Copied={1}, Resumed={2}, Failed={3}) | {4:N2} GB",
                                    totalFiles, copiedFiles, resumedFiles, failedFiles, totalBytes / 1073741824.0));
                                mw.Flush();
                            }
                        }
                    }

                    for (int i = subFolders.Count - 1; i >= 0; i--)
                        stack.Push(Tuple.Create(subFolders[i].ObjectId, subFolders[i].RelPath));
                }
            }
            sw.Stop();
            Console.WriteLine(string.Format("DONE: {0} files (Copied={1}, Resumed={2}, Failed={3}) | {4:N2} GB in {5:N1}s",
                totalFiles, copiedFiles, resumedFiles, failedFiles, totalBytes / 1073741824.0, sw.Elapsed.TotalSeconds));
        }

        public void Dispose()
        {
            if (_keysMeta != null) { Marshal.ReleaseComObject(_keysMeta); _keysMeta = null; }
            if (_keysName != null) { Marshal.ReleaseComObject(_keysName); _keysName = null; }
            if (_keysNameFb != null) { Marshal.ReleaseComObject(_keysNameFb); _keysNameFb = null; }
            if (_resources != null) { Marshal.ReleaseComObject(_resources); _resources = null; }
            if (_properties != null) { Marshal.ReleaseComObject(_properties); _properties = null; }
            if (_content != null) { Marshal.ReleaseComObject(_content); _content = null; }
            if (_device != null) { try { _device.Close(); } catch { } Marshal.ReleaseComObject(_device); _device = null; }
        }
    }
}
'@

Add-Type -TypeDefinition $csharpCode -Language CSharp
$copier = New-Object WpdReadOnlyBackup.ReadOnlyCopier
try {
    $copier.OpenReadOnly($DeviceFilter)
    $root = $copier.ResolvePath($SourceRelPath)
    if (-not $root) { throw "Folder not found on phone: $SourceRelPath" }
    $copier.CopyTreeStreaming($root.ObjectId, $DestDir, $LogDir)
}
finally {
    $copier.Dispose()
}
