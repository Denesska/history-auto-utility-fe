package com.denhau.hau;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;

import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

public class SharedFilePluginTest {
    @Rule
    public final TemporaryFolder folder = new TemporaryFolder();

    @Test
    public void recognizesSpreadsheetExtensionsCaseInsensitively() throws IOException {
        File file = createFile("cached-share", new byte[] {1, 2, 3, 4});
        assertTrue(SharedFilePlugin.looksLikeSpreadsheet("charging.XLSX", file));
        assertTrue(SharedFilePlugin.looksLikeSpreadsheet("charging.XLS", file));
    }

    @Test
    public void recognizesZipSignatureWithoutSpreadsheetExtension() throws IOException {
        File file = createFile("share", new byte[] {'P', 'K', 3, 4, 5});
        assertTrue(SharedFilePlugin.looksLikeSpreadsheet("unknown.bin", file));
    }

    @Test
    public void recognizesOleSignatureWithoutSpreadsheetExtension() throws IOException {
        File file = createFile("share", new byte[] {(byte) 0xD0, (byte) 0xCF, 0x11, (byte) 0xE0});
        assertTrue(SharedFilePlugin.looksLikeSpreadsheet("unknown.bin", file));
    }

    @Test
    public void rejectsUnrecognizedAndTruncatedSignatures() throws IOException {
        File unrelated = createFile("unrelated", new byte[] {'P', 'K', 5, 6});
        File truncated = createFile("truncated", new byte[] {'P', 'K', 3});
        assertFalse(SharedFilePlugin.looksLikeSpreadsheet("unknown.bin", unrelated));
        assertFalse(SharedFilePlugin.looksLikeSpreadsheet("unknown.bin", truncated));
    }

    @Test
    public void rejectsUnreadableShareWithoutSpreadsheetExtension() {
        assertFalse(SharedFilePlugin.looksLikeSpreadsheet(
            "unknown.bin", new File(folder.getRoot(), "missing")
        ));
    }

    private File createFile(String name, byte[] contents) throws IOException {
        File file = folder.newFile(name);
        Files.write(file.toPath(), contents);
        return file;
    }
}
